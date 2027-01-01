<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import { formatNumber } from '$lib/shared-kernel/format';
	import { tick, untrack } from 'svelte';
	import {
		dailyTotals,
		localDay,
		type ActivityListItemDto,
		type CalendarDay,
		type HeatMetric,
		type Period
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, METRICS, legend } from './heat';
	import { formatDistance, formatTime, formatUp, periodTitle } from './labels';
	import MonthList from './MonthList.svelte';
	import { yearSummary, type PeriodSummary } from './month-summary';
	import YearHeatmap from './YearHeatmap.svelte';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/** Every total of a period, what was not measured, and the split by kind; a year also by month and day. */
	let {
		period,
		summary,
		items,
		day,
		today,
		open,
		openDay,
		close
	}: {
		/** The month or year shown by the page. */
		period: Period;
		/** Its totals. */
		summary: PeriodSummary;
		/** All activities. */
		items: readonly ActivityListItemDto[];
		/** The chosen day. */
		day: CalendarDay;
		/** Today. */
		today: CalendarDay;
		/** Show a month or year around a day on the page. */
		open: (unit: 'month' | 'year', day: CalendarDay) => void;
		/** Open a day's activities, or its only activity directly. */
		openDay: (day: CalendarDay) => void;
		/** Closes the dialog. */
		close: () => void;
	} = $props();

	/** The year; null for a week or a month. */
	const year = $derived(period.unit === 'year' ? Number(period.from.slice(0, 4)) : null);
	/** The months of the year. */
	const months = $derived(year === null ? null : yearSummary(items, year, today, localDay));
	/** The totals of each day. */
	const days = $derived(year === null ? null : dailyTotals(items, localDay));
	/** What the calendar shows: load, time or number. */
	let metric = $state<HeatMetric>('load');
	/** The chosen day in the calendar. */
	let selected = $state(untrack(() => day));
	/** The calendar on the page. */
	let heatmap = $state<HTMLElement>();

	/** The totals as rows. */
	const measured = $derived.by(() => {
		const { totals, activeDays } = summary;
		/** One row. */
		const row = (name: string, total: { sum: number | null; missing: number }, text: string) => ({
			name,
			text,
			missing: total.sum === null ? 0 : total.missing
		});
		const { movingSeconds: time, distanceM: distance, elevationGainM: up, tss } = totals;
		return [
			row(m.stat_time, time, formatTime(time.sum === null ? null : time.sum / 60)),
			row(
				m.stat_distance,
				distance,
				formatDistance(distance.sum === null ? null : distance.sum / 1000)
			),
			row(m.stat_climbing, up, formatUp(up.sum)),
			row(m.stat_load, tss, tss.sum === null ? '--' : formatNumber(tss.sum)),
			{ name: m.active_days, text: String(activeDays.size), missing: 0 }
		];
	});

	/** Arrow keys walk through the days; a tap or Enter opens that day's activities. */
	async function pick(to: CalendarDay, focus = false) {
		if (!focus) return openDay(to);
		selected = to;
		await tick();
		heatmap?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
	}
</script>

<Sheet title={periodTitle(period, today)} large={year !== null} open inAddress onclose={close}>
	{#if months && days && year !== null}
		<MonthList summary={months} selected={day} showMonth={(first) => open('month', first)} />
		<div class="chart" bind:this={heatmap}>
			<div class="metrics" role="group" aria-label={m.heatmap_metric}>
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
			<ul class="legend" aria-label={m.legend(METRICS[metric].label)}>
				{#each legend(metric) as entry (entry.level)}
					<li>
						<i
							class={{ unknown: entry.level === 'unknown' }}
							style:background={entry.level === 'unknown' ? undefined : HEAT_COLORS[entry.level]}
							aria-hidden="true"
						></i>{entry.label}
					</li>
				{/each}
			</ul>
		</div>
	{:else if !summary.totals.activities}
		<p>{m.no_activities}</p>
	{:else}
		<dl>
			{#each measured as row (row.name)}
				<div>
					<dt>{row.name}</dt>
					<dd>
						{row.text}
						{#if row.missing}<small>{m.not_measured_count(row.missing)}</small>{/if}
					</dd>
				</div>
			{/each}
		</dl>
		<table>
			<thead>
				<tr>
					<th scope="col">{m.stat_kind}</th>
					<th scope="col">{m.activities}</th>
					<th scope="col">{m.stat_time}</th>
					<th scope="col">{m.stat_distance}</th>
				</tr>
			</thead>
			<tbody>
				{#each summary.kinds as { label, totals } (label)}
					{const seconds = $derived(totals.movingSeconds.sum)}
					{const metres = $derived(totals.distanceM.sum)}
					<tr>
						<th scope="row">{label}</th>
						<td>{totals.activities}</td>
						<td>{formatTime(seconds === null ? null : seconds / 60)}</td>
						<td>{formatDistance(metres === null ? null : metres / 1000)}</td>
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
