<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import {
		activityMinutes,
		dailyTotals,
		localDay,
		type ActivityListItemDto,
		type CalendarDay,
		type HeatMetric,
		type Period,
		type Unit
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, METRICS, legend } from './heat';
	import { formatDistance, formatTime, formatUp, periodTitle } from './labels';
	import MonthList from './MonthList.svelte';
	import { yearSummary, type PeriodSummary } from './month-summary';
	import Sheet from './Sheet.svelte';
	import YearHeatmap from './YearHeatmap.svelte';

	/** Every total of a period, what was not measured, and the split by kind; a year also by month and day. */
	let {
		period,
		summary,
		items,
		day,
		today,
		locale,
		open,
		close
	}: {
		period: Period;
		summary: PeriodSummary;
		items: readonly ActivityListItemDto[];
		day: CalendarDay;
		today: CalendarDay;
		locale: string;
		/** Show the period of this kind around a day on the page. */
		open: (unit: Unit, day: CalendarDay) => void;
		close: () => void;
	} = $props();

	const year = $derived(period.unit === 'year' ? Number(period.from.slice(0, 4)) : null);
	const months = $derived(year === null ? null : yearSummary(items, year, today, localDay));
	/** The heatmap counts time as the blocks do. */
	const days = $derived(
		year === null
			? null
			: dailyTotals(
					items.map((item) => ({ ...item, durationMinutes: activityMinutes(item) })),
					localDay
				)
	);
	let metric = $state<HeatMetric>('load');
	let selected = $state(untrack(() => day));
	let heatmap = $state<HTMLElement>();

	const measured = $derived.by(() => {
		const { totals, activeDays } = summary;
		const row = (name: string, total: { sum: number | null; missing: number }, text: string) => ({
			name,
			text,
			missing: total.sum === null ? 0 : total.missing
		});
		const { movingSeconds: time, distanceM: distance, elevationGainM: up, tss } = totals;
		return [
			row('Time', time, formatTime(time.sum === null ? null : time.sum / 60, locale)),
			row(
				'Distance',
				distance,
				formatDistance(distance.sum === null ? null : distance.sum / 1000, locale)
			),
			row('Climbing', up, formatUp(up.sum, locale)),
			row('Load', tss, tss.sum === null ? '--' : Math.round(tss.sum).toLocaleString(locale)),
			{ name: 'Active days', text: String(activeDays.size), missing: 0 }
		];
	});

	/** Arrow keys walk through the days; a tap or Enter opens the week. */
	async function pick(to: CalendarDay, focus = false) {
		if (!focus) return open('week', to);
		selected = to;
		await tick();
		heatmap?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
	}
</script>

<Sheet title={periodTitle(period, today, locale)} large={year !== null} {close}>
	{#if months && days && year !== null}
		<MonthList summary={months} selected={day} showMonth={(first) => open('month', first)} />
		<div class="chart" bind:this={heatmap}>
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
			<YearHeatmap {days} {year} {metric} {selected} {today} {pick} />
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
		</div>
	{:else if !summary.totals.activities}
		<p>No activities</p>
	{:else}
		<dl>
			{#each measured as row (row.name)}
				<div>
					<dt>{row.name}</dt>
					<dd>
						{row.text}
						{#if row.missing}<small>{row.missing} not measured</small>{/if}
					</dd>
				</div>
			{/each}
		</dl>
		<table>
			<thead>
				<tr>
					<th scope="col">Kind</th>
					<th scope="col">Activities</th>
					<th scope="col">Time</th>
					<th scope="col">Distance</th>
				</tr>
			</thead>
			<tbody>
				{#each summary.kinds as { label, totals } (label)}
					{@const seconds = totals.movingSeconds.sum}
					{@const metres = totals.distanceM.sum}
					<tr>
						<th scope="row">{label}</th>
						<td>{totals.activities}</td>
						<td>{formatTime(seconds === null ? null : seconds / 60, locale)}</td>
						<td>{formatDistance(metres === null ? null : metres / 1000, locale)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</Sheet>

<style>
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
		gap: 1rem;
		margin: 0.5rem 0 1.5rem;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	dd {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 750;
		letter-spacing: -0.02em;
	}
	small {
		display: block;
		color: var(--color-muted);
		font-size: 0.875rem;
		font-weight: 400;
		letter-spacing: 0;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.6rem 0 0.6rem 0.5rem;
		border-top: 1px solid var(--color-border);
		text-align: right;
	}
	th:first-child {
		padding-left: 0;
		text-align: left;
	}
	tbody th {
		font-weight: 600;
	}
	thead th {
		border: 0;
		color: var(--color-muted);
		font-size: 0.875rem;
		font-weight: 400;
	}
	.chart {
		margin-top: 2rem;
	}
	.metrics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 1rem;
	}
	.metrics button {
		min-height: 44px;
		border: 0;
		border-radius: 14px;
		background: none;
		color: var(--color-text-strong);
	}
	.metrics [aria-pressed='true'] {
		background: var(--color-text-strong);
		color: var(--color-surface);
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 1rem;
		padding: 0;
		font-size: 0.875rem;
		list-style: none;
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
	.legend .unknown {
		background: repeating-linear-gradient(
			135deg,
			var(--color-surface) 0 2px,
			var(--color-control-border) 2px 4px
		);
	}
</style>
