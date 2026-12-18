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
	import {
		COLUMNS,
		DEFAULT_COLUMNS,
		NO_FILTERS,
		activeFilterCount,
		filterActivities,
		type ColumnKey,
		type ListFilters
	} from './activities/activity-list';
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
	const initialColumns = params.get('cols');

	let view = $state<View>(VIEWS.some(([v]) => v === initialView) ? (initialView as View) : 'list');
	let selected = $state<CalendarDay>(isCalendarDay(initialDay) ? initialDay : today);
	let metric = $state<HeatMetric>(
		initialMetric && initialMetric in METRICS ? (initialMetric as HeatMetric) : 'load'
	);
	let sport = $state('all');
	let filters = $state<ListFilters>({ ...NO_FILTERS });
	/** Shown columns; only a choice that differs from the default goes into the address. */
	let columns = $state<ColumnKey[]>(
		initialColumns === null
			? [...DEFAULT_COLUMNS]
			: DEFAULT_COLUMNS.filter((key) => initialColumns.split(',').includes(key))
	);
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
	const listItems = $derived(filterActivities(filtered, filters, localDay));
	const listFilterCount = $derived(activeFilterCount(filters));
	const customized = $derived((sport !== 'all' ? 1 : 0) + listFilterCount);
	/** Number input to filter value: empty or not a number means no limit. */
	const limit = (value: string) => {
		const parsed = Number.parseFloat(value);
		return value.trim() === '' || !Number.isFinite(parsed) ? null : parsed;
	};
	/** One removable chip per active list filter, so a filtered list never looks incomplete. */
	const chips = $derived.by(() => {
		const active: { label: string; clear: Partial<ListFilters> }[] = [];
		const search = filters.search.trim();
		if (search) active.push({ label: `Search: ${search}`, clear: { search: '' } });
		if (filters.from)
			active.push({ label: `From ${longDate(filters.from)}`, clear: { from: null } });
		if (filters.to) active.push({ label: `To ${longDate(filters.to)}`, clear: { to: null } });
		if (filters.minKm !== null)
			active.push({ label: `At least ${filters.minKm} km`, clear: { minKm: null } });
		if (filters.maxKm !== null)
			active.push({ label: `At most ${filters.maxKm} km`, clear: { maxKm: null } });
		if (filters.minElevation !== null)
			active.push({
				label: `At least ${filters.minElevation} m climbing`,
				clear: { minElevation: null }
			});
		return active;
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

	// Keep the period and columns in the address so back from an activity returns here. Only
	// these choices are tracked: reading the reactive page URL here would re-run on every update.
	$effect(() => {
		const state: Record<string, string> = { view, day: selected, metric };
		if (columns.length !== DEFAULT_COLUMNS.length) state.cols = columns.join(',');
		const query = String(new URLSearchParams(state));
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
			Customize{customized ? ` (${customized})` : ''}
		</button>
	</div>

	{#if sport !== 'all' || (view === 'list' && chips.length)}
		<ul class="chips" aria-label="Active activity filters">
			{#if sport !== 'all'}
				<li>
					<button type="button" onclick={() => (sport = 'all')}>
						Sport: {sportLabel} <span aria-hidden="true">×</span><span class="visually-hidden">
							, remove
						</span>
					</button>
				</li>
			{/if}
			{#if view === 'list'}
				{#each chips as chip (chip.label)}
					<li>
						<button type="button" onclick={() => (filters = { ...filters, ...chip.clear })}>
							{chip.label} <span aria-hidden="true">×</span><span class="visually-hidden">
								, remove
							</span>
						</button>
					</li>
				{/each}
			{/if}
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
			{#if view === 'list'}
				<fieldset>
					<legend>List filters</legend>
					<div class="pair">
						<label>
							From
							<input
								type="date"
								value={filters.from ?? ''}
								onchange={(event) =>
									(filters = { ...filters, from: event.currentTarget.value || null })}
							/>
						</label>
						<label>
							To
							<input
								type="date"
								value={filters.to ?? ''}
								onchange={(event) =>
									(filters = { ...filters, to: event.currentTarget.value || null })}
							/>
						</label>
					</div>
					<div class="pair">
						<label>
							Min. distance (km)
							<input
								type="number"
								inputmode="decimal"
								min="0"
								value={filters.minKm ?? ''}
								onchange={(event) =>
									(filters = { ...filters, minKm: limit(event.currentTarget.value) })}
							/>
						</label>
						<label>
							Max. distance (km)
							<input
								type="number"
								inputmode="decimal"
								min="0"
								value={filters.maxKm ?? ''}
								onchange={(event) =>
									(filters = { ...filters, maxKm: limit(event.currentTarget.value) })}
							/>
						</label>
					</div>
					<label>
						Min. elevation gain (m)
						<input
							type="number"
							inputmode="numeric"
							min="0"
							value={filters.minElevation ?? ''}
							onchange={(event) =>
								(filters = { ...filters, minElevation: limit(event.currentTarget.value) })}
						/>
					</label>
				</fieldset>
			{/if}
			<fieldset>
				<legend>Table columns</legend>
				<p class="hint">Date and title are always shown.</p>
				<div class="checks">
					{#each COLUMNS.filter((column) => !column.fixed) as column (column.key)}
						<label class="check">
							<input
								type="checkbox"
								checked={columns.includes(column.key)}
								onchange={(event) =>
									(columns = event.currentTarget.checked
										? DEFAULT_COLUMNS.filter((key) => key === column.key || columns.includes(key))
										: columns.filter((key) => key !== column.key))}
							/>
							{column.long}
						</label>
					{/each}
				</div>
			</fieldset>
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
				<h2 id="activities-list-heading" class="visually-hidden">
					{sport === 'all' ? 'All activities' : `${sportLabel} activities`}
				</h2>
				<label class="search">
					<span class="visually-hidden">Search activities by title or sport</span>
					<input
						type="search"
						placeholder="Search by title or sport"
						autocomplete="off"
						value={filters.search}
						oninput={(event) => (filters = { ...filters, search: event.currentTarget.value })}
					/>
				</label>
				<p class="count" role="status">
					<strong>{listItems.length}</strong>
					{listItems.length === 1 ? 'activity' : 'activities'}{listFilterCount || sport !== 'all'
						? ` of ${items.length}`
						: ''}
				</p>
				{#if listItems.length}
					<ActivityTable items={listItems} label="Activities" {columns} />
				{:else}
					<p>
						No activities match the active filters.
						<button
							type="button"
							class="link"
							onclick={() => {
								filters = { ...NO_FILTERS };
								sport = 'all';
							}}
						>
							Clear all filters
						</button>
					</p>
				{/if}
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
						{columns}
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
					<ActivityTable items={periodItems} label="Activities in {heading}" {columns} />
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
		max-height: 90dvh;
		overflow-y: auto;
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
	fieldset {
		display: grid;
		gap: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		padding: 0.75rem;
		margin: 0;
	}
	legend {
		font-weight: 600;
		padding: 0 0.25rem;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	input:not([type='checkbox']) {
		min-height: 48px;
		box-sizing: border-box;
		width: 100%;
	}
	.checks {
		display: grid;
		gap: 0.25rem;
	}
	label.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 400;
		min-height: 44px;
	}
	label.check input {
		width: 1.25rem;
		height: 1.25rem;
	}
	.hint {
		margin: 0;
		color: var(--color-muted);
		font-size: 0.9rem;
	}
	.search {
		display: block;
		margin-bottom: 0.5rem;
	}
	.search input {
		font-size: 1rem;
		padding: 0 0.9rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 0.5rem;
	}
	.count {
		margin: 0.5rem 0;
		color: var(--color-muted);
	}
	.count strong {
		color: var(--color-text-strong);
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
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
