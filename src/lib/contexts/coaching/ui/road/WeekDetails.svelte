<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { EffortBlock } from '$lib/shared-kernel/effort';
	import type { RoadWeek } from '../../application/queries/coach-road';
	import { kindLabel } from '../../application/queries/coach-road';
	import { formatDate, hours } from '$lib/shared-kernel/format';
	import { sportLabel } from '../../application/dto';
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import type { PosterId } from '../posters/poster';
	import WeekStrip from './WeekStrip.svelte';
	import EffortShape from '$lib/ui/effort/EffortShape.svelte';
	import SeasonHill from './SeasonHill.svelte';
	import CoachIcon from './CoachIcon.svelte';
	import FormFacts from './FormFacts.svelte';

	/**
	 * WeekDetails: one week or the goal. Used in the popup and in the desktop panel.
	 * Order: title; dates and time; week strip; day details; season facts; form facts.
	 */
	let {
		week,
		isGoal = false,
		goalName,
		goalLabel,
		facts,
		art = 'gran-fondo',
		sport = 'ride',
		who = 'man',
		weeks = [],
		current = null,
		me = 0,
		form = null,
		readWorkout,
		onturn,
		onfeel,
		onwhy
	}: {
		/** The week to show; null at the goal. */
		week: RoadWeek | null;
		/** Whether this is the goal, not a week. */
		isGoal?: boolean;
		/** The name of the goal. */
		goalName?: string;
		/** The day of the goal, in words. */
		goalLabel?: string;
		/** The numbers of the whole season. */
		facts?: {
			/** The minutes of the biggest week. */
			biggestWeek: number;
			/** The minutes a week the goal asks for; null when unknown. */
			goalAsks: number | null;
			/** The minutes of the longest session. */
			longestSession: number;
			/** What the longest session is called. */
			longestLabel: string;
		};
		/** The poster of the goal. */
		art?: PosterId;
		/** The plan's sport. */
		sport?: string;
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
		/** All weeks of the plan. */
		weeks?: readonly RoadWeek[];
		/** The week with today in it; null before the start and after the end. */
		current?: number | null;
		/** The place of the rider on the small hill. */
		me?: number;
		/** Fitness, fatigue and form; null when unknown. */
		form?: CombinedFormDto | null;
		/** Reads the name and the shape of a workout. */
		readWorkout?: (id: string) => Promise<{
			title: string | null;
			blocks: readonly EffortBlock[] | null;
		}>;
		/** Called to go a week forward or back. */
		onturn?: (by: number) => void;
		/** Called to tell how the athlete feels. */
		onfeel?: () => void;
		/** Called to ask why the coach chose this. */
		onwhy?: () => void;
	} = $props();

	// The tapped day belongs to its week: another week starts at its own day again.
	let tapped = $state<{ week: number; day: number } | null>(null);
	/** The tapped day; null when none is tapped in this week. */
	const picked = $derived(tapped && tapped.week === week?.n ? tapped.day : null);

	/** The title. */
	const title = $derived(isGoal ? goalName : week?.current ? 'Your week' : `Week ${week?.n ?? ''}`);

	/** The dates and the time of the week. */
	const line = $derived(
		isGoal
			? goalLabel
			: week
				? `${formatDate(week.startDate, 'day')} to ${formatDate(week.endDate, 'day')}, ${week.current ? `${hours(week.done)} of ${hours(week.minutes)}` : hours(week.minutes)}`
				: ''
	);

	/** The day whose details are shown. */
	const selectedDay = $derived(
		week
			? week.days[
					picked ?? (week.current ? week.days.findIndex((d) => d.today) : longestDayIndex(week))
				]
			: null
	);

	// The selected day's workout as effort blocks, read once per workout and cached by the route.
	let shape = $state<{
		/** The name of the workout; null when unknown. */
		title: string | null;
		/** Its blocks of effort; null when unknown. */
		blocks: readonly EffortBlock[] | null;
	} | null>(null);
	$effect(() => {
		const id = selectedDay?.session?.workoutId;
		if (!id || !readWorkout) {
			shape = null;
			return;
		}
		let live = true;
		shape = null;
		void readWorkout(id).then((read) => {
			if (live) shape = read;
		});
		return () => {
			live = false;
		};
	});

	/** Finds the day with the longest session. */
	function longestDayIndex(w: RoadWeek): number {
		let best = 0;
		let bestMinutes = 0;
		w.days.forEach((d, i) => {
			const m = d.session?.minutes ?? 0;
			if (m > bestMinutes) {
				bestMinutes = m;
				best = i;
			}
		});
		return best;
	}
</script>

<div class="more">
	{#if !isGoal}
		<h2>{title}</h2>
	{/if}
	<div class="turn">
		<button
			class="round"
			aria-label="Week before"
			disabled={week?.n === 1}
			onclick={() => onturn?.(-1)}
		>
			<CoachIcon name="back" size={24} />
		</button>
		<p class="num">{line}</p>
		<button class="round" aria-label="Week after" disabled={isGoal} onclick={() => onturn?.(1)}>
			<CoachIcon name="next" size={24} />
		</button>
	</div>

	{#if week}
		<WeekStrip
			days={week.days}
			label="Week {week.n}"
			chosen={picked}
			ontap={(d) => (tapped = { week: week.n, day: d })}
		/>
		{#if selectedDay}
			<h3>
				{selectedDay.today ? 'Today' : formatDate(selectedDay.date, 'weekday')}: {selectedDay.session
					? kindLabel(selectedDay.session.kind, selectedDay.session.sport, sportLabel).toLowerCase()
					: selectedDay.ridden
						? `not planned, ${hours(selectedDay.riddenMinutes)}`
						: 'rest'}
			</h3>
			{#if selectedDay.session}
				{#if shape?.blocks}
					<div class="shape">
						<EffortShape blocks={shape.blocks} gap={2} label="Effort: {shape.title ?? 'workout'}" />
					</div>
				{/if}
				<dl class="facts">
					<div>
						<dt>Time</dt>
						<dd>{hours(selectedDay.session.done ?? selectedDay.session.minutes)}</dd>
					</div>
					<div>
						<dt>Load</dt>
						<dd>
							{selectedDay.session.load == null ? '--' : Math.round(selectedDay.session.load)}
						</dd>
					</div>
					<div>
						<dt>Effort</dt>
						<dd>{selectedDay.session.intensity === 'hard' ? 'Hard' : 'Easy'}</dd>
					</div>
				</dl>
				{#if selectedDay.session.title}
					<p class="muted">{selectedDay.session.title}</p>
				{/if}
			{/if}
		{/if}
	{/if}

	<h3>Your season</h3>
	{#if weeks.length}
		<SeasonHill {art} {sport} {who} {weeks} {current} goalAsks={facts?.goalAsks ?? null} {me} />
	{/if}
	{#if isGoal && facts}
		<dl class="facts">
			<div>
				<dt>Biggest week</dt>
				<dd>{hours(facts.biggestWeek)}</dd>
			</div>
			<div>
				<dt>Goal asks</dt>
				<dd>{facts.goalAsks != null ? hours(facts.goalAsks) : '--'}</dd>
			</div>
			<div>
				<dt>Longest {facts.longestLabel}</dt>
				<dd>{hours(facts.longestSession)}</dd>
			</div>
		</dl>
	{/if}

	{#if week?.current}
		<h3>How you are doing</h3>
		<FormFacts {form} />
		<div class="rows">
			<button class="row" onclick={onfeel}>
				<b>How do you feel?</b>
				<CoachIcon name="next" />
			</button>
			<button class="row" onclick={onwhy}>
				<b>Why this day</b>
				<CoachIcon name="next" />
			</button>
		</div>
	{/if}
</div>

<style>
	.more h2 {
		font-size: 1.5rem;
		margin: 0 0 0.5rem;
	}
	.turn {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin-bottom: 0.75rem;
	}
	.turn p {
		flex: 1;
		text-align: center;
		font-weight: 600;
		margin: 0;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
		background: none;
		color: var(--color-text);
		border: 0;
		cursor: pointer;
	}
	.round:disabled {
		opacity: 0.3;
	}
	.more h3 {
		margin: 1.25rem 0 0.6rem;
		font-size: 1.25rem;
	}
	.facts {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.75rem;
		margin: 0.75rem 0 1rem;
	}
	.facts dt {
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	.facts dd {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.rows {
		display: grid;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 56px;
		border-radius: 0;
		border-top: 1px solid var(--color-border);
		background: none;
		color: inherit;
		border-left: 0;
		border-right: 0;
		border-bottom: 0;
		cursor: pointer;
		text-align: left;
		padding: 0;
	}
	.row > :last-child {
		margin-left: auto;
	}
	.row b {
		font-weight: 650;
	}
	.muted {
		color: var(--color-muted);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
</style>
