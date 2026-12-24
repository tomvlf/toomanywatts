<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadDay, RoadWeek } from '../../application/queries/coach-road';
	import { kindLabel } from '../../application/queries/coach-road';
	import { shortHours } from '../../application/queries/duration';
	import { sportLabel } from '../../application/dto';
	import CoachIcon from './CoachIcon.svelte';

	/**
	 * WeekStrip: seven day buttons, the same as in the plan setup.
	 * Shows each day's kind, status, and time.
	 */
	let {
		week,
		chosen,
		ontap
	}: {
		week: RoadWeek;
		chosen?: number;
		ontap?: (day: number) => void;
	} = $props();

	const top = $derived(
		Math.max(1, ...week.days.map((d) => d.session?.minutes ?? 0))
	);

	function dayLabel(day: RoadDay): string {
		const s = day.session;
		if (!s) return 'rest';
		const name = kindLabel(s.kind, s.sport, sportLabel).toLowerCase();
		if (s.status === 'completed') return `${name}, done, ${shortHours(s.done)}`;
		if (s.status === 'missed') return `${name}, missed`;
		if (s.status === 'withheld') return `${name}, held back`;
		return `${name}, ${shortHours(s.minutes)}`;
	}

	function barHeight(day: RoadDay): number {
		if (!day.session) return 0;
		return Math.round(12 + 34 * (day.session.minutes / top));
	}
</script>

<div class="week" role="group" aria-label="Week {week.n}">
	{#each week.days as day (day.date)}
		<button
			class="day"
			class:off={!day.session}
			class:today={day.today}
			data-kind={day.session?.kind}
			data-status={day.session?.status === 'completed' ? 'done' : day.session?.status}
			aria-pressed={chosen === day.d}
			aria-label="{day.date}{day.today ? ', today' : ''}: {dayLabel(day)}"
			onclick={() => ontap?.(day.d)}
		>
			<b>{new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</b>
			{#if day.session}
				<i style:height="{barHeight(day)}px">
					{#if day.session.status === 'completed'}
						<CoachIcon name="check" size={16} />
					{/if}
				</i>
				<span class="num">{shortHours(day.session.done ?? day.session.minutes)}</span>
			{:else}
				<span></span>
				<span class="num">Rest</span>
			{/if}
		</button>
	{/each}
</div>

<style>
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 5px;
	}
	.day {
		position: relative;
		display: grid;
		grid-template-rows: auto 1fr auto;
		justify-items: center;
		gap: 4px;
		height: 116px;
		padding: 0.5rem 0;
		border-radius: 14px;
		color: inherit;
		box-shadow: inset 0 0 0 1px var(--color-border);
		font-size: 0.875rem;
		line-height: 1.2;
		text-align: center;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.day b {
		font-weight: 650;
	}
	.day i {
		align-self: end;
		width: 14px;
		border-radius: 5px;
		background: color-mix(in srgb, var(--action) 45%, var(--color-surface));
		display: grid;
		place-items: center;
	}
	.day[data-kind='hard'] i,
	.day[data-kind='long'] i {
		background: var(--action);
	}
	.day[data-status='done'] i,
	.day[data-status='completed'] i {
		width: 26px;
		height: 26px !important;
		border-radius: 50%;
		background: var(--action);
		color: var(--color-on-action);
	}
	.day[data-status='missed'] i,
	.day[data-status='withheld'] i {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--color-control-border);
	}
	.day.off {
		color: var(--color-muted);
		box-shadow: none;
	}
	.day[aria-pressed='true'],
	.day.today {
		box-shadow: inset 0 0 0 2px var(--action);
	}
	.day.today {
		background: color-mix(in srgb, var(--action) 12%, var(--color-surface));
	}
	.day[aria-pressed='true'] {
		background: var(--action);
		color: var(--color-on-action);
	}
	.day[aria-pressed='true'] i {
		background: var(--color-on-action);
		color: var(--action);
	}
	.num {
		font-variant-numeric: tabular-nums;
		font-size: 0.8125rem;
	}
</style>
