<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadDay } from '../../application/queries/coach-road';
	import { kindLabel } from '../../application/queries/coach-road';
	import { formatDate, shortHours } from '$lib/shared-kernel/format';
	import { sportLabel } from '../../application/dto';
	import CoachIcon from './CoachIcon.svelte';

	/**
	 * WeekStrip: seven day buttons with what each day is: done, still to come, not recorded,
	 * missed, held back, or the goal. Coach picks a day with them, Home opens one.
	 */
	let {
		days,
		label,
		chosen,
		planned = true,
		ontap
	}: {
		/** The seven days. */
		days: readonly RoadDay[];
		/** The name of the week. */
		label: string;
		/** The picked day, null for none yet; leave it out where a tap opens the day instead. */
		chosen?: number | null;
		/** Whether there is a plan: without one an empty day is not called rest. */
		planned?: boolean;
		/** Called with the tapped day. */
		ontap?: (day: number) => void;
	} = $props();

	/** The minutes of the longest session. */
	const top = $derived(Math.max(1, ...days.map((d) => d.session?.minutes ?? 0)));

	/** Ridden time of a done day: its session's own, else everything recorded. */
	const doneMinutes = (day: RoadDay) => day.session?.done ?? day.riddenMinutes;

	/** The line under the mark. */
	function time(day: RoadDay): string {
		if (day.mark === 'done') return shortHours(doneMinutes(day));
		if (day.mark === 'open') return '--';
		if (day.mark === 'goal') return 'Goal';
		if (day.session) return shortHours(day.session.minutes);
		return planned ? 'Rest' : '';
	}

	/** The same in words. */
	function said({ mark, session, ...day }: RoadDay): string {
		if (mark === 'goal') return 'goal day';
		if (!session)
			return mark === 'done'
				? `done, ${shortHours(day.riddenMinutes)}`
				: planned
					? 'rest'
					: 'no activity';
		const name = kindLabel(session.kind, session.sport, sportLabel).toLowerCase();
		if (mark === 'done') return `${name}, done, ${shortHours(session.done ?? day.riddenMinutes)}`;
		if (mark === 'missed') return `${name}, missed, ${shortHours(session.minutes)}`;
		if (mark === 'held') return `${name}, held back, ${shortHours(session.minutes)}`;
		if (mark === 'open') return `${name}, nothing recorded`;
		return `${name}, ${shortHours(session.minutes)}`;
	}

	/** The height of a day's bar, in pixels. */
	const barHeight = (day: RoadDay) => Math.round(12 + 34 * ((day.session?.minutes ?? 0) / top));
</script>

<div class="week" role="group" aria-label={label}>
	{#each days as day (day.date)}
		<button
			type="button"
			class="day"
			class:off={!day.mark}
			class:today={day.today}
			data-kind={day.session?.kind}
			data-status={day.mark}
			aria-pressed={chosen === undefined ? undefined : chosen === day.d}
			aria-label="{formatDate(day.date, 'weekdayDayLong')}{day.today ? ', today' : ''}: {said(day)}"
			onclick={() => ontap?.(day.d)}
		>
			<b>{formatDate(day.date, 'weekdayShort')}</b>
			<i style:--h={day.mark ? `${barHeight(day)}px` : null}>
				{#if day.mark === 'done'}
					<CoachIcon name="check" size={16} />
				{:else if day.mark === 'missed'}
					<CoachIcon name="close" size={16} width={3} />
				{:else if day.mark === 'open'}
					?
				{:else if day.mark === 'goal'}
					<CoachIcon name="flag" size={24} />
				{/if}
			</i>
			<span class="num">{time(day)}</span>
		</button>
	{/each}
</div>

<style>
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: var(--strip-gap, 5px);
	}
	.day {
		position: relative;
		display: grid;
		grid-template-rows: auto 1fr auto;
		justify-items: center;
		gap: var(--day-gap, 4px);
		height: var(--strip-height, 7.25rem);
		padding: var(--day-pad, 0.5rem) 0;
		border-radius: 14px;
		color: inherit;
		box-shadow: inset 0 0 0 1px var(--color-border);
		/* Seven days share the width, so large text grows only until they would touch. */
		font-size: min(var(--day-text, 0.875rem), max(16px, 4.4vw));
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
		display: grid;
		place-items: center;
		width: var(--bar-width, 14px);
		height: calc(var(--h) * var(--bar-scale, 1));
		border-radius: 5px;
		background: var(--color-effort-easy);
		font-style: normal;
		font-weight: 700;
		line-height: 1;
	}
	.day[data-kind='hard'] i {
		background: var(--color-effort-hard);
	}
	.day[data-kind='long'] i {
		background: var(--color-effort-long);
	}
	/* A day with an answer has a ring: filled when done, empty when missed or not recorded. */
	.day[data-status='done'] i,
	.day[data-status='missed'] i,
	.day[data-status='open'] i {
		width: 26px;
		height: 26px;
		border-radius: 50%;
	}
	.day[data-status='done'] i {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.day[data-status='missed'] i,
	.day[data-status='open'] i,
	.day[data-status='held'] i {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--color-control-border);
	}
	.day[data-status='missed'] {
		color: var(--color-muted);
	}
	.day.off i,
	.day[data-status='goal'] i {
		width: auto;
		height: auto;
		background: none;
		color: var(--action);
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
		background: var(--color-text);
		color: var(--color-surface);
	}
	.day[aria-pressed='true'] i {
		background: var(--color-surface);
		color: var(--color-text);
	}
	.day[aria-pressed='true']:is(.off, [data-status='goal']) i {
		background: none;
		color: inherit;
	}
	.num {
		font-variant-numeric: tabular-nums;
		font-size: var(--day-time, 0.8125rem);
	}
</style>
