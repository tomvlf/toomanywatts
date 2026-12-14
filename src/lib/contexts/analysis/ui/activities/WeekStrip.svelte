<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		addDays,
		heatLevel,
		weekDays,
		type ActivityListItemDto,
		type CalendarDay,
		type DayTotals,
		type HeatMetric
	} from '../../application/queries/activity-calendar';
	import { HEAT_COLORS, cellValue, describeTotals, heatInk, longDate } from './heat';

	/**
	 * Seven shaded day tiles, Monday first, each naming its activities. Arrow keys move
	 * between days; the selected day's activities are listed by the page below.
	 */
	let {
		days,
		items,
		dayOf,
		metric,
		selected,
		today,
		pick
	}: {
		days: ReadonlyMap<CalendarDay, DayTotals>;
		items: readonly ActivityListItemDto[];
		dayOf: (time: number) => CalendarDay;
		metric: HeatMetric;
		selected: CalendarDay;
		today: CalendarDay;
		pick: (day: CalendarDay, focus?: boolean) => void;
	} = $props();

	const week = $derived(weekDays(selected));
	const sportsByDay = $derived.by(() => {
		const byDay: Record<CalendarDay, string[]> = {};
		for (const item of items) {
			if (item.recordedAt == null) continue;
			const day = dayOf(item.recordedAt);
			if (day < week[0] || day > week[6]) continue;
			(byDay[day] ??= []).push(item.sportLabel + (item.simulated ? ' (simulated)' : ''));
		}
		return byDay;
	});
	const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };

	function keydown(event: KeyboardEvent, day: CalendarDay) {
		const step = steps[event.key];
		if (step === undefined) return;
		event.preventDefault();
		pick(addDays(day, step), true);
	}
</script>

<div class="week" role="group" aria-label="Days of the week">
	{#each week as day (day)}
		{@const totals = days.get(day)}
		{@const level = heatLevel(totals, metric)}
		<button
			type="button"
			class="day"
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
			<span class="name">
				{longDate(day, { weekday: 'short', month: 'short', year: undefined })}
			</span>
			<span class="value">{cellValue(totals, metric) || '·'}</span>
			<span class="sports">{(sportsByDay[day] ?? []).join(', ') || 'No activity'}</span>
		</button>
	{/each}
</div>

<style>
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px;
		font-variant-numeric: tabular-nums;
	}
	.day {
		display: grid;
		gap: 0.25rem;
		align-content: start;
		min-height: 7rem;
		padding: 0.5rem;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 0.5rem;
		text-align: left;
		font-weight: 600;
	}
	.name {
		font-size: 0.85rem;
	}
	.value {
		font-size: 1.4rem;
		font-weight: 800;
	}
	.sports {
		font-size: 0.85rem;
		font-weight: 500;
		overflow-wrap: anywhere;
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
	@media (max-width: 640px) {
		.week {
			grid-template-columns: minmax(0, 1fr);
		}
		.day {
			min-height: 0;
			grid-template-columns: 1fr auto;
		}
		.sports {
			grid-column: 1 / -1;
		}
	}
</style>
