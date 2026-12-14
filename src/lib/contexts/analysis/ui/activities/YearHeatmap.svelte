<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		addDays,
		heatLevel,
		yearWeeks,
		type CalendarDay,
		type DayTotals,
		type HeatMetric
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, describeTotals, longDate } from './heat';

	/**
	 * A year of days as week columns, Monday at the top. One cell is in the tab order;
	 * arrow keys move a day (up/down) or a week (left/right) and pick that day.
	 */
	let {
		days,
		year,
		metric,
		selected,
		today,
		pick
	}: {
		days: ReadonlyMap<CalendarDay, DayTotals>;
		year: number;
		metric: HeatMetric;
		selected: CalendarDay;
		today: CalendarDay;
		pick: (day: CalendarDay, focus?: boolean) => void;
	} = $props();

	const weeks = $derived(yearWeeks(year));
	const months = [
		'Jan',
		'Feb',
		'Mar',
		'Apr',
		'May',
		'Jun',
		'Jul',
		'Aug',
		'Sep',
		'Oct',
		'Nov',
		'Dec'
	];
	const monthColumns = $derived(
		months.map((name, index) => {
			const first = `${year}-${String(index + 1).padStart(2, '0')}-01`;
			return { name, column: weeks.findIndex((week) => week.includes(first)) + 1 };
		})
	);
	const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };

	/** Move the selection with arrow keys; the page re-renders and focuses the new day. */
	function keydown(event: KeyboardEvent, day: CalendarDay) {
		const step = steps[event.key];
		if (step === undefined) return;
		event.preventDefault();
		pick(addDays(day, step), true);
	}
</script>

<div class="scroll" role="region" aria-label="{year} activity heatmap">
	<div class="layout" style:--columns={weeks.length}>
		<div class="months" aria-hidden="true">
			{#each monthColumns as month (month.name)}
				<span style:grid-column={month.column}>{month.name}</span>
			{/each}
		</div>
		<div class="weekdays" aria-hidden="true">
			<span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span
			></span>
		</div>
		<div class="grid" role="group" aria-label="Days of {year}">
			{#each weeks as week, w (w)}
				{#each week as day, d (d)}
					{#if day}
						{@const totals = days.get(day)}
						{@const level = heatLevel(totals, metric)}
						<button
							type="button"
							class="cell"
							class:unknown={level === 'unknown'}
							class:today={day === today}
							data-day={day}
							data-level={level}
							style:background={level === 'unknown' ? undefined : HEAT_COLORS[level]}
							tabindex={day === selected ? 0 : -1}
							aria-pressed={day === selected}
							aria-current={day === today ? 'date' : undefined}
							aria-label="{longDate(day)}: {describeTotals(totals)}"
							title="{longDate(day)}: {describeTotals(totals)}"
							onclick={() => pick(day)}
							onkeydown={(event) => keydown(event, day)}
						></button>
					{:else}
						<span class="cell blank" aria-hidden="true"></span>
					{/if}
				{/each}
			{/each}
		</div>
	</div>
</div>

<style>
	.scroll {
		overflow-x: auto;
		padding: 0.25rem 0.25rem 0.75rem;
	}
	.layout {
		--cell: 1rem;
		--gap: 3px;
		display: grid;
		grid-template-columns: 2.4rem auto;
		gap: 0.25rem 0.4rem;
		width: max-content;
	}
	.months {
		grid-column: 2;
		display: grid;
		grid-template-columns: repeat(var(--columns), var(--cell));
		column-gap: var(--gap);
		font-size: 0.8rem;
		color: var(--color-muted);
	}
	.months span {
		white-space: nowrap;
	}
	.weekdays,
	.grid {
		display: grid;
		grid-template-rows: repeat(7, var(--cell));
		gap: var(--gap);
	}
	.weekdays {
		font-size: 0.75rem;
		line-height: var(--cell);
		color: var(--color-muted);
	}
	.grid {
		grid-auto-flow: column;
		grid-auto-columns: var(--cell);
	}
	.cell {
		width: var(--cell);
		height: var(--cell);
		min-height: 0;
		padding: 0;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 3px;
	}
	.cell.blank {
		border-color: transparent;
	}
	.cell.unknown {
		background: repeating-linear-gradient(
			135deg,
			var(--color-surface) 0 2px,
			var(--color-control-border) 2px 4px
		);
	}
	.cell.today {
		box-shadow: inset 0 0 0 2px var(--color-focus);
	}
	.cell[aria-pressed='true'] {
		outline: 3px solid var(--color-text);
		outline-offset: 1px;
	}
	.cell:focus-visible {
		outline: 4px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
