<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, bus } from '$lib/composition';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import {
		addDays,
		addMonths,
		dailyTotals,
		isCalendarDay,
		isoWeek,
		localDay,
		rangeTotals,
		weekDays,
		type ActivityListItemDto,
		type CalendarDay,
		type HeatMetric
	} from '../application/queries/activity-calendar';
	import ActivityTable from './activities/ActivityTable.svelte';
	import WeekStrip from './activities/WeekStrip.svelte';
	import MonthGrid from './activities/MonthGrid.svelte';
	import YearHeatmap from './activities/YearHeatmap.svelte';
	import {
		HEAT_COLORS,
		METRICS,
		describeTotals,
		formatLoad,
		formatMinutes,
		legend,
		longDate
	} from './activities/heat';

	/**
	 * Every saved activity as a list, or as a week, month or year heatmap shaded by load,
	 * time or count. Reads stored summaries only; view, day and metric live in the URL so
	 * returning from an activity restores the same period.
	 */
	type View = 'list' | 'week' | 'month' | 'year';
	const VIEWS: readonly [View, string][] = [
		['list', 'List'],
		['week', 'Week'],
		['month', 'Month'],
		['year', 'Year']
	];
	const params = page.url.searchParams;
	const today = localDay(Date.now());
	const initialView = params.get('view');
	const initialDay = params.get('day') ?? '';
	const initialMetric = params.get('metric');

	let view = $state<View>(VIEWS.some(([v]) => v === initialView) ? (initialView as View) : 'list');
	let selected = $state<CalendarDay>(isCalendarDay(initialDay) ? initialDay : today);
	let metric = $state<HeatMetric>(
		initialMetric && initialMetric in METRICS ? (initialMetric as HeatMetric) : 'load'
	);
	let sport = $state('all');
	let items = $state<ActivityListItemDto[]>([]);
	let status = $state('Reading activities...');
	let error = $state('');
	let pending = $state(0);
	let drawer = $state<HTMLDialogElement>();
	let root = $state<HTMLElement>();

	const filtered = $derived(sport === 'all' ? items : items.filter((item) => item.sport === sport));
	const days = $derived(dailyTotals(filtered, localDay));
	const year = $derived(Number(selected.slice(0, 4)));
	const month = $derived(Number(selected.slice(5, 7)));
	const range = $derived.by((): [CalendarDay, CalendarDay] | null => {
		if (view === 'week') {
			const week = weekDays(selected);
			return [week[0], week[6]];
		}
		if (view === 'month') {
			const first = `${selected.slice(0, 7)}-01`;
			return [first, addDays(addMonths(first, 1), -1)];
		}
		if (view === 'year') return [`${year}-01-01`, `${year}-12-31`];
		return null;
	});
	const inRange = (item: ActivityListItemDto, from: CalendarDay, to: CalendarDay) => {
		if (item.recordedAt == null) return false;
		const day = localDay(item.recordedAt);
		return day >= from && day <= to;
	};
	const periodItems = $derived(
		range ? filtered.filter((item) => inRange(item, range[0], range[1])) : filtered
	);
	const totals = $derived(
		range ? rangeTotals(days, range[0], range[1]) : rangeTotals(days, '0000-01-01', '9999-12-31')
	);
	const simulatedCount = $derived(periodItems.filter((item) => item.simulated).length);
	const undatedCount = $derived(
		range ? 0 : filtered.filter((item) => item.recordedAt == null).length
	);
	/** Why counted activities lack load; unanalyzed ones are reported as pending instead. */
	const gaps = $derived.by(() => {
		const count = { 'no-threshold': 0, 'no-samples': 0, 'no-match': 0 };
		for (const item of periodItems)
			if (item.loadGap && !item.simulated && item.recordedAt != null) count[item.loadGap]++;
		return count;
	});
	const dayItems = $derived(filtered.filter((item) => inRange(item, selected, selected)));
	const monthRows = $derived(
		Array.from({ length: 12 }, (_, index) => {
			const first = `${year}-${String(index + 1).padStart(2, '0')}-01`;
			return {
				name: new Date(`${first}T12:00:00`).toLocaleDateString(undefined, { month: 'long' }),
				first,
				totals: rangeTotals(days, first, addDays(addMonths(first, 1), -1))
			};
		})
	);
	const heading = $derived.by(() => {
		if (view === 'week') {
			const [from, to] = range!;
			const short = { weekday: undefined, year: undefined, month: 'short' } as const;
			return `Week ${isoWeek(from)} · ${longDate(from, short)} to ${longDate(to, { ...short, year: 'numeric' })}`;
		}
		if (view === 'month')
			return new Date(`${selected}T12:00:00`).toLocaleDateString(undefined, {
				month: 'long',
				year: 'numeric'
			});
		if (view === 'year') return String(year);
		return 'All activities';
	});
	const unit = $derived(view === 'week' ? 'week' : view === 'month' ? 'month' : 'year');
	const sportLabel = $derived(SPORTS[sport]?.label ?? sport);

	/** Read summaries only; a failure is shown, never an empty history. */
	async function load() {
		try {
			const app = await application();
			const [result, queue] = await Promise.all([app.activities(), app.analysisStatus()]);
			pending = queue.ok ? queue.value.pending : 0;
			if (!result.ok) error = result.error;
			else {
				items = result.value;
				error = '';
			}
		} catch (cause) {
			error = `Cannot read activities: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** Select a day; keyboard moves focus to the same day in the re-rendered grid. */
	async function pick(day: CalendarDay, focus = false) {
		selected = day;
		if (!focus) return;
		await tick();
		root?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
	}

	/** Step one period back or forward, keeping the selected weekday or date where possible. */
	function step(direction: -1 | 1) {
		selected =
			view === 'week'
				? addDays(selected, 7 * direction)
				: addMonths(selected, view === 'month' ? direction : 12 * direction);
	}

	// Keep the period in the address so back from an activity returns here. Only the three
	// choices are tracked: reading the reactive page URL here would re-run on every update.
	$effect(() => {
		const query = String(new URLSearchParams({ view, day: selected, metric }));
		if (`?${query}` !== location.search)
			void goto(resolve(`/activities?${query}`), { replace: true, shallow: true });
	});

	onMount(() => {
		void load();
		return bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		});
	});
</script>

<div class="activities-page" bind:this={root}>
	<h1>Activities</h1>
	<p class="local">Saved on this device only. Calendar days follow this device's clock.</p>

	<div class="toolbar">
		<div class="views" role="group" aria-label="Activities view">
			{#each VIEWS as [id, label] (id)}
				<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>
					{label}
				</button>
			{/each}
		</div>
		<button
			type="button"
			class="customize"
			aria-haspopup="dialog"
			onclick={() => drawer?.showModal()}
		>
			Customize{sport !== 'all' ? ' (1)' : ''}
		</button>
	</div>

	{#if sport !== 'all'}
		<ul class="chips" aria-label="Active activity filters">
			<li><button type="button" onclick={() => (sport = 'all')}>Sport: {sportLabel} ×</button></li>
		</ul>
	{/if}

	<dialog
		class="drawer"
		aria-labelledby="activities-drawer-heading"
		closedby="any"
		bind:this={drawer}
	>
		<form method="dialog" class="filters">
			<h2 id="activities-drawer-heading">Customize activities</h2>
			<label>
				Sport
				<select bind:value={sport}>
					<option value="all">All sports</option>
					{#each Object.values(SPORTS) as option (option.id)}
						<option value={option.id}>{option.label}</option>
					{/each}
				</select>
			</label>
			<div class="actions"><button>Done</button></div>
		</form>
	</dialog>

	{#if status}<p role="status">{status}</p>
	{:else if error}<p role="alert">{error}</p>
	{:else}
		{#if view !== 'list'}
			<div class="period">
				<button type="button" aria-label="Previous {unit}" onclick={() => step(-1)}>‹</button>
				<h2 aria-live="polite">{heading}</h2>
				<button type="button" aria-label="Next {unit}" onclick={() => step(1)}>›</button>
				<button type="button" onclick={() => pick(today)}>Today</button>
			</div>
		{/if}

		{#if totals.tssMissing || totals.minutesMissing || simulatedCount || undatedCount || pending}
			<p class="note">
				{#if totals.tssMissing}{totals.tssMissing} without load.{/if}
				{#if gaps['no-threshold']}
					{gaps['no-threshold']} with no FTP or threshold on their date. FTP is estimated from your rides'
					best 20-minute power once analysis finishes; for anything earlier,
					<a href={resolve('/athlete')}>add an earlier threshold on Athlete</a>.
				{/if}
				{#if gaps['no-samples']}
					{gaps['no-samples']} with no recorded samples, such as a GPS-only file.
				{/if}
				{#if gaps['no-match']}
					{gaps['no-match']} without the measurement their threshold needs, such as power for FTP.
				{/if}
				{#if totals.minutesMissing}{totals.minutesMissing} without time.{/if}
				{#if simulatedCount}{simulatedCount} simulated, not counted.{/if}
				{#if undatedCount}{undatedCount} undated, listed but not on a day.{/if}
				{#if pending}Analyzing {pending} in the background; load appears when it finishes.{/if}
			</p>
		{/if}

		{#if !items.length}
			<p>No activities yet. Record or import one to see it here.</p>
		{:else if view === 'list'}
			<section aria-labelledby="activities-list-heading">
				<h2 id="activities-list-heading">
					{sport === 'all' ? 'All activities' : `${sportLabel} activities`}, newest first
				</h2>
				<ActivityTable items={filtered} label="Activities" />
			</section>
		{:else}
			<section aria-labelledby="activities-chart-heading">
				<div class="chart-head">
					<h2 id="activities-chart-heading">
						{METRICS[metric].label} per day{sport === 'all' ? '' : ` · ${sportLabel}`}
					</h2>
					<div class="metrics" role="group" aria-label="Heatmap metric">
						{#each Object.entries(METRICS) as [id, entry] (id)}
							<button
								type="button"
								aria-pressed={metric === id}
								onclick={() => (metric = id as HeatMetric)}
							>
								{entry.label}
							</button>
						{/each}
					</div>
				</div>
				{#if view === 'week'}
					<WeekStrip {days} items={filtered} dayOf={localDay} {metric} {selected} {today} {pick} />
				{:else if view === 'month'}
					<MonthGrid {days} {year} {month} {metric} {selected} {today} {pick} />
				{:else}
					<YearHeatmap {days} {year} {metric} {selected} {today} {pick} />
				{/if}
				<ul class="legend" aria-label="{METRICS[metric].label} legend">
					{#each legend(metric) as entry (entry.level)}
						<li>
							<i
								class:unknown={entry.level === 'unknown'}
								style:background={entry.level === 'unknown' ? undefined : HEAT_COLORS[entry.level]}
								aria-hidden="true"
							></i>{entry.label}
						</li>
					{/each}
				</ul>
			</section>

			<section aria-labelledby="activities-day-heading">
				<h2 id="activities-day-heading">{longDate(selected)}</h2>
				{#if view === 'year'}
					<!-- Year cells are too small to aim at on a phone: step the selected day instead. -->
					<div class="day-steps">
						<button type="button" onclick={() => pick(addDays(selected, -1))}>Previous day</button>
						<button type="button" onclick={() => pick(addDays(selected, 1))}>Next day</button>
					</div>
				{/if}
				<p>{describeTotals(days.get(selected))}.</p>
				{#if dayItems.length}<ActivityTable
						items={dayItems}
						label="Activities on {longDate(selected)}"
					/>{/if}
			</section>

			{#if view === 'year'}
				<section aria-labelledby="activities-months-heading">
					<h2 id="activities-months-heading">Months of {year}</h2>
					<div class="scroll" role="region" aria-label="Totals per month">
						<table>
							<thead>
								<tr>
									<th scope="col">Month</th>
									<th scope="col" class="num">Activities</th>
									<th scope="col" class="num">Time</th>
									<th scope="col" class="num">Load</th>
								</tr>
							</thead>
							<tbody>
								{#each monthRows as row (row.first)}
									<tr>
										<th scope="row">
											<button
												type="button"
												class="link"
												onclick={() => {
													selected = row.first;
													view = 'month';
												}}
											>
												{row.name}
											</button>
										</th>
										<td class="num">{row.totals.activities}</td>
										<td class="num">
											{row.totals.activities ? formatMinutes(row.totals.minutes) : '--'}
										</td>
										<td class="num">{row.totals.activities ? formatLoad(row.totals.tss) : '--'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{:else}
				<section aria-labelledby="activities-period-heading">
					<h2 id="activities-period-heading">Activities this {unit}</h2>
					<ActivityTable items={periodItems} label="Activities in {heading}" />
				</section>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.day-steps {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
	.day-steps button {
		min-height: 48px;
		min-width: 48px;
	}
	.local,
	.note {
		color: var(--color-muted);
		margin-top: 0;
	}
	.toolbar,
	.chart-head,
	.period {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		margin: 1rem 0;
	}
	/* Arrows hug the heading on one line, even at 360 px; the heading wraps inside. */
	.period {
		flex-wrap: nowrap;
		justify-content: start;
		gap: 0.5rem;
	}
	.period h2 {
		flex: 1 1 auto;
		min-width: 0;
		font-size: 1.15rem;
		margin: 0;
		text-align: center;
	}
	.views,
	.metrics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	button {
		min-height: 48px;
	}
	.views button,
	.metrics button,
	.chips button {
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		border: 1px solid var(--color-border-strong);
	}
	.views button[aria-pressed='true'],
	.metrics button[aria-pressed='true'] {
		background: var(--action);
		color: var(--color-on-action);
		border-color: var(--action);
	}
	.chart-head h2 {
		margin: 0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		list-style: none;
		margin: 0 0 1rem;
		padding: 0;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 1rem;
		list-style: none;
		padding: 0;
		font-size: 0.85rem;
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.legend i {
		width: 1rem;
		height: 1rem;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 3px;
	}
	.legend i.unknown {
		background: repeating-linear-gradient(
			135deg,
			var(--color-surface) 0 2px,
			var(--color-control-border) 2px 4px
		);
	}
	section {
		margin-top: 1.5rem;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--color-border);
	}
	.num {
		text-align: right;
	}
	.link {
		background: none;
		border: 0;
		padding: 0;
		color: var(--action);
		text-decoration: underline;
		min-height: 44px;
	}
	.drawer {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		margin: auto 0 0;
		padding: 1.25rem;
		border: 0;
		border-radius: 1rem 1rem 0 0;
	}
	.drawer::backdrop {
		background: var(--color-shadow);
	}
	.filters {
		display: grid;
		gap: 1rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	select {
		min-height: 48px;
	}
	.actions {
		display: flex;
		justify-content: end;
	}
	@media (min-width: 720px) {
		.drawer {
			width: 22rem;
			max-height: none;
			height: 100%;
			margin: 0 0 0 auto;
			border-radius: 1rem 0 0 1rem;
		}
	}
</style>
