<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import {
		addDays,
		heatLevel,
		yearWeeks,
		type CalendarDay,
		type DayTotals,
		type HeatMetric
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, describeTotals } from './heat';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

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
		/** The totals of each day. */
		days: ReadonlyMap<CalendarDay, DayTotals>;
		/** The year. */
		year: number;
		/** What the colors show: load, time or number. */
		metric: HeatMetric;
		/** The chosen day. */
		selected: CalendarDay;
		/** Today. */
		today: CalendarDay;
		/** Called to choose a day. */
		pick: (day: CalendarDay, focus?: boolean) => void;
	} = $props();

	/** The weeks of the year, each with seven days. */
	const weeks = $derived(yearWeeks(year));
	/** The column in which each month begins, named in the active locale. */
	const monthColumns = $derived(
		Array.from({ length: 12 }, (_, index) => {
			const first = `${year}-${String(index + 1).padStart(2, '0')}-01`;
			return {
				name: formatDate(first, 'monthShort'),
				column: weeks.findIndex((week) => week.includes(first)) + 1
			};
		})
	);
	/** Short weekday names for the labelled rows (Mon, Wed, Fri), in the active locale. */
	const weekdayRow = [
		formatDate('2024-01-01', 'weekdayShort'),
		'',
		formatDate('2024-01-03', 'weekdayShort'),
		'',
		formatDate('2024-01-05', 'weekdayShort'),
		'',
		''
	];
	/** How many days each arrow key moves. */
	const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };

	/** Move the selection with arrow keys; the page re-renders and focuses the new day. */
	function keydown(event: KeyboardEvent, day: CalendarDay) {
		const step = steps[event.key];
		if (step === undefined) return;
		event.preventDefault();
		pick(addDays(day, step), true);
	}

	/**
	 * On a phone a year leaves cells of a few pixels: a tap that misses every button picks the
	 * day whose cell centre is nearest, so the whole grid is one touch surface.
	 */
	function tapNearest(event: MouseEvent) {
		const target = event.target as HTMLElement;
		if (target.closest('[data-day]')) return;
		const layout = event.currentTarget as HTMLElement;
		let nearest: string | undefined;
		let best = Infinity;
		for (const cell of layout.querySelectorAll<HTMLElement>('[data-day]')) {
			const box = cell.getBoundingClientRect();
			const distance = Math.hypot(
				event.clientX - (box.left + box.width / 2),
				event.clientY - (box.top + box.height / 2)
			);
			if (distance < best) {
				best = distance;
				nearest = cell.dataset.day;
			}
		}
		// Only taps on or between cells count, not on the month and weekday labels.
		if (nearest && best <= 24) pick(nearest as CalendarDay);
	}
</script>

<div class="heatmap" role="region" aria-label={m.year_heatmap(String(year))}>
	<!-- Taps between cells pick the nearest day; each day stays a keyboard-reachable button. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="layout" style:--columns={weeks.length} onclick={tapNearest}>
		{#each monthColumns as month (month.name)}
			<span class="month" aria-hidden="true" style:grid-column="{month.column + 1} / span 4">
				{month.name}
			</span>
		{/each}
		{#each weekdayRow as name, row (row)}
			<span class="weekday" aria-hidden="true" style:grid-row={row + 2}>{name}</span>
		{/each}
		<div class="grid" role="group" aria-label={m.days_of_year(String(year))}>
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
							style:grid-column={w + 2}
							style:grid-row={d + 2}
							style:background={level === 'unknown' ? undefined : HEAT_COLORS[level]}
							tabindex={day === selected ? 0 : -1}
							aria-pressed={day === selected}
							aria-current={day === today ? 'date' : undefined}
							aria-label="{formatDate(day, 'weekdayDateLong')}: {describeTotals(totals)}"
							title="{formatDate(day, 'weekdayDateLong')}: {describeTotals(totals)}"
							onclick={() => pick(day)}
							onkeydown={(event) => keydown(event, day)}
						></button>
					{/if}
				{/each}
			{/each}
		</div>
	</div>
</div>

<style>
	/* The year always fits the width: columns shrink to square cells instead of scrolling. */
	.heatmap {
		container-type: inline-size;
		padding: 0.25rem 0.25rem 0.75rem;
	}
	.layout {
		--gap: clamp(1px, 0.5cqi, 3px);
		display: grid;
		grid-template-columns: 2rem repeat(var(--columns), minmax(0, 1fr));
		gap: var(--gap);
		max-width: calc(2rem + var(--columns) * 1.4rem);
	}
	.month {
		grid-row: 1;
		font-size: clamp(0.6rem, 3.4cqi, 0.8rem);
		color: var(--color-muted);
		white-space: nowrap;
		line-height: 1.4;
	}
	.weekday {
		grid-column: 1;
		align-self: center;
		font-size: clamp(0.6rem, 2.6cqi, 0.75rem);
		line-height: 1;
		color: var(--color-muted);
	}
	/* The day buttons sit directly in the layout grid, so weekday rows line up with them. */
	.grid {
		display: contents;
	}
	.cell {
		width: 100%;
		aspect-ratio: 1;
		height: auto;
		min-height: 0;
		min-width: 0;
		padding: 0;
		border: 1px solid var(--color-control-border-soft);
		border-radius: clamp(1px, 0.4cqi, 3px);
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
