<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		addDays,
		heatLevel,
		isoWeek,
		monthWeeks,
		rangeTotals,
		type CalendarDay,
		type DayTotals,
		type HeatMetric
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, cellValue, describeTotals, heatInk, longDate } from './heat';

	/**
	 * Month as Monday-first weeks: each day cell is shaded by the chosen metric and writes
	 * its value; the last column totals the week. Arrow keys move by day or week.
	 */
	let {
		days,
		year,
		month,
		metric,
		selected,
		today,
		pick
	}: {
		days: ReadonlyMap<CalendarDay, DayTotals>;
		year: number;
		month: number;
		metric: HeatMetric;
		selected: CalendarDay;
		today: CalendarDay;
		pick: (day: CalendarDay, focus?: boolean) => void;
	} = $props();

	const weeks = $derived(monthWeeks(year, month));
	const prefix = $derived(`${year}-${String(month).padStart(2, '0')}`);
	const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
	const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	function keydown(event: KeyboardEvent, day: CalendarDay) {
		const step = steps[event.key];
		if (step === undefined) return;
		event.preventDefault();
		pick(addDays(day, step), true);
	}
</script>

<div class="scroll" role="region" aria-label="Month calendar">
	<div class="month" role="group" aria-label="Days of the month">
		<span class="head" aria-hidden="true">Wk</span>
		{#each names as name (name)}<span class="head" aria-hidden="true">{name}</span>{/each}
		<span class="head" aria-hidden="true">Week</span>
		{#each weeks as week (week[0])}
			{@const total = rangeTotals(days, week[0], week[6])}
			<span class="wk" aria-hidden="true">{isoWeek(week[0])}</span>
			{#each week as day (day)}
				{@const totals = days.get(day)}
				{@const level = heatLevel(totals, metric)}
				<button
					type="button"
					class="day"
					class:outside={!day.startsWith(prefix)}
					class:unknown={level === 'unknown'}
					class:today={day === today}
					data-day={day}
					data-level={level}
					style:background={level === 'unknown' ? undefined : HEAT_COLORS[level]}
					style:color={heatInk(level)}
					tabindex={day === selected ? 0 : -1}
					aria-pressed={day === selected}
					aria-current={day === today ? 'date' : undefined}
					aria-label="{longDate(day)}: {describeTotals(totals)}"
					onclick={() => pick(day)}
					onkeydown={(event) => keydown(event, day)}
				>
					<span class="date">{Number(day.slice(8))}</span>
					<span class="value">{cellValue(totals, metric)}</span>
				</button>
			{/each}
			<span class="total" aria-label="Week {isoWeek(week[0])}: {describeTotals(total)}">
				{cellValue(total, metric) || '·'}
			</span>
		{/each}
	</div>
</div>

<style>
	.scroll {
		overflow-x: auto;
		padding: 0.25rem;
	}
	.month {
		display: grid;
		grid-template-columns: 2rem repeat(7, minmax(2.75rem, 1fr)) 3.5rem;
		gap: 4px;
		min-width: 22rem;
		font-variant-numeric: tabular-nums;
	}
	.head {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--color-muted);
		text-align: center;
	}
	.wk,
	.total {
		align-self: center;
		text-align: center;
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	.total {
		font-weight: 700;
		color: var(--color-text);
	}
	.day {
		display: grid;
		grid-template-rows: auto 1fr;
		align-items: start;
		min-height: 3.5rem;
		padding: 0.25rem 0.35rem;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 0.4rem;
		text-align: left;
		font-weight: 600;
	}
	.day .date {
		font-size: 0.8rem;
	}
	.day .value {
		align-self: end;
		text-align: right;
		font-weight: 800;
	}
	/* Neighbouring months keep full contrast; the dashed edge marks them. */
	.day.outside {
		border-style: dashed;
	}
	.day.unknown {
		background: repeating-linear-gradient(
			135deg,
			var(--color-surface) 0 4px,
			var(--color-border) 4px 8px
		);
	}
	.day.today {
		box-shadow: inset 0 0 0 3px var(--color-focus);
	}
	.day[aria-pressed='true'] {
		outline: 3px solid var(--color-text);
		outline-offset: 1px;
	}
	.day:focus-visible {
		outline: 4px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
