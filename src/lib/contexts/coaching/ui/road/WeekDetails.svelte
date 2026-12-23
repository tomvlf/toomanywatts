<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadWeek, RoadDay } from '../../application/queries/coach-road';
	import { hours, clock, kindLabel } from '../../application/queries/coach-road';
	import WeekStrip from './WeekStrip.svelte';
	import EffortShape from './EffortShape.svelte';
	import CoachIcon from './CoachIcon.svelte';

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
		onturn,
		onfeel,
		onwhy
	}: {
		week: RoadWeek | null;
		isGoal?: boolean;
		goalName?: string;
		goalLabel?: string;
		facts?: { biggestWeek: number; goalAsks: number | null; longestSession: number; longestLabel: string };
		onturn?: (by: number) => void;
		onfeel?: () => void;
		onwhy?: () => void;
	} = $props();

	let picked = $state<number | null>(null);

	const title = $derived(
		isGoal ? goalName : week?.current ? 'Your week' : `Week ${week?.n ?? ''}`
	);

	const line = $derived(
		isGoal
			? goalLabel
			: week
				? `${formatDate(week.startDate)} to ${formatDate(week.endDate)}, ${week.current ? `${hours(week.done)} of ${hours(week.minutes)}` : hours(week.minutes)}`
				: ''
	);

	const selectedDay = $derived(
		week ? week.days[picked ?? (week.current ? week.days.findIndex((d) => d.today) : longestDayIndex(week))] : null
	);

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

	function formatDate(date: string): string {
		return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	}
</script>

<div class="more">
	{#if !isGoal}
		<h2>{title}</h2>
	{/if}
	<div class="turn">
		<button class="round" aria-label="Week before" disabled={week?.n === 1} onclick={() => onturn?.(-1)}>
			<CoachIcon name="back" size={24} />
		</button>
		<p class="num">{line}</p>
		<button class="round" aria-label="Week after" onclick={() => onturn?.(1)}>
			<CoachIcon name="next" size={24} />
		</button>
	</div>

	{#if week}
		<WeekStrip {week} chosen={picked ?? undefined} ontap={(d) => (picked = d)} />
		{#if selectedDay}
			<h3>{selectedDay.today ? 'Today' : formatDayLong(selectedDay.date)}: {selectedDay.session ? selectedDay.session.kind : 'rest'}</h3>
			{#if selectedDay.session}
				<EffortShape
					blocks={[{ minutes: selectedDay.session.minutes, from: 50, to: 75 }]}
					label={selectedDay.session.title ?? undefined}
				/>
				<dl class="facts">
					<div><dt>Time</dt><dd>{hours(selectedDay.session.done ?? selectedDay.session.minutes)}</dd></div>
					<div><dt>Load</dt><dd>{selectedDay.session.load ?? '--'}</dd></div>
					<div><dt>Effort</dt><dd>{selectedDay.session.intensity === 'hard' ? 'Hard' : 'Easy'}</dd></div>
				</dl>
				{#if selectedDay.session.title}
					<p class="muted">{selectedDay.session.title}</p>
				{/if}
			{/if}
		{/if}
	{/if}

	<h3>Your season</h3>
	{#if isGoal && facts}
		<dl class="facts">
			<div><dt>Biggest week</dt><dd>{hours(facts.biggestWeek)}</dd></div>
			<div><dt>Goal asks</dt><dd>{facts.goalAsks != null ? hours(facts.goalAsks) : '--'}</dd></div>
			<div><dt>Longest {facts.longestLabel}</dt><dd>{hours(facts.longestSession)}</dd></div>
		</dl>
	{/if}

	{#if week?.current}
		<h3>How you are doing</h3>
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
		border-top: 1px solid var(--color-border);
		background: none;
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

<script lang="ts" module>
	function formatDayLong(date: string): string {
		return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
			weekday: 'long',
			timeZone: 'UTC'
		});
	}
</script>
