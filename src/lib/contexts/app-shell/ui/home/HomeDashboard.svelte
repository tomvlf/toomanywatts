<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GoalEvent } from '$lib/contexts/coaching/application/dto';
	import type {
		PlanCalendarSession,
		PlanCalendarWeek
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import {
		formWord,
		goalCountdown
	} from '$lib/contexts/coaching/application/queries/coach-summary';

	/**
	 * Home after v1's overview: form, the next session, this week against the plan, the
	 * weekly streak and the goal. Every card has an empty state with one next step; unknown
	 * values show `--`. The page loads the data; this component only lays it out.
	 */
	let {
		form,
		week,
		next,
		nextTitle,
		goal,
		today,
		streak,
		hasPlan,
		start
	}: {
		/** Newest all-sports fitness, fatigue and form; `source` names what was added up. */
		form: { ctl: number | null; atl: number | null; tsb: number | null; source: string } | null;
		week: PlanCalendarWeek | null;
		next: (PlanCalendarSession & { date: string }) | null;
		nextTitle: string | null;
		goal: GoalEvent | null;
		today: string;
		streak: number | null;
		hasPlan: boolean;
		start: (sessionId: string) => void;
	} = $props();

	// The ring spans TSB -40 to +30; the number and the word carry the value, not the arc alone.
	const RADIUS = 42;
	const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
	const share = $derived(form?.tsb == null ? 0 : Math.min(1, Math.max(0, (form.tsb + 40) / 70)));
	const word = $derived(formWord(form?.tsb ?? null));
	const minutes = (value: number | null) => (value == null ? '--' : `${Math.round(value)} min`);
	const whole = (value: number | null) => (value == null ? '--' : String(Math.round(value)));
	const day = (date: string) =>
		date === today
			? 'Today'
			: new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
					weekday: 'long',
					day: 'numeric',
					month: 'short',
					timeZone: 'UTC'
				});
	/** Done against planned for one week goal; no plan or nothing planned has no meter. */
	const goals = $derived(
		week
			? [
					{
						label: 'Training time',
						done: week.done.minutes,
						planned: week.planned.count ? week.planned.minutes : null,
						format: minutes
					},
					{
						label: 'Load',
						done: week.done.tss,
						planned: week.planned.count ? week.planned.tss : null,
						format: whole
					},
					{
						label: 'Sessions',
						done: week.completed,
						planned: week.planned.count || null,
						format: whole
					}
				]
			: []
	);
</script>

<div class="dashboard">
	<section class="card" aria-labelledby="home-form">
		<h2 id="home-form">Form</h2>
		<div class="ring">
			<svg viewBox="0 0 100 100" aria-hidden="true">
				<circle class="track" cx="50" cy="50" r={RADIUS} />
				{#if form?.tsb != null}
					<circle
						class="value"
						cx="50"
						cy="50"
						r={RADIUS}
						stroke-dasharray="{share * CIRCUMFERENCE} {CIRCUMFERENCE}"
						transform="rotate(-90 50 50)"
					/>
				{/if}
			</svg>
			<p class="ring-value">
				<span class="number">{whole(form?.tsb ?? null)}</span><span class="unit">TSB</span>
			</p>
		</div>
		{#if form}
			<p>{word ? `Form is ${word}.` : 'Form is unknown for the last day.'}</p>
			<p class="small">
				Fitness {whole(form.ctl)} · fatigue {whole(form.atl)}, estimated from {form.source}.
			</p>
		{:else}
			<p>No load history yet.</p>
			<p><a href={resolve('/player')}>Record an activity</a></p>
		{/if}
	</section>

	<section class="card" aria-labelledby="home-next">
		<h2 id="home-next">Next session</h2>
		{#if next}
			<p class="when">{day(next.date)}</p>
			<p class="what">
				{nextTitle ?? 'Planned workout'} · {next.minutes} min {next.intensity}
			</p>
			{#if next.date === today}
				<button type="button" class="primary" onclick={() => start(next.id)}>Start</button>
			{:else}
				<a href={resolve('/workout/[id]', { id: next.workoutId })}>Open the workout</a>
			{/if}
		{:else if hasPlan}
			<p>Nothing planned in the next two weeks.</p>
			<p><a href={resolve('/coach')}>Open Coach</a></p>
		{:else}
			<p>No plan yet.</p>
			<p><a href={resolve('/coach')}>Create a plan</a></p>
		{/if}
	</section>

	<section class="card" aria-labelledby="home-week">
		<h2 id="home-week">This week</h2>
		{#if week && hasPlan && week.planned.count}
			<ul class="goals">
				{#each goals as item (item.label)}
					<li>
						<span class="goal-label">{item.label}</span>
						<span class="goal-value">{item.format(item.done)} of {item.format(item.planned)}</span>
						{#if item.planned && item.done != null}
							<meter min="0" max={item.planned} value={Math.min(item.done, item.planned)}>
								{item.format(item.done)} of {item.format(item.planned)}
							</meter>
						{/if}
					</li>
				{/each}
			</ul>
		{:else if week}
			<p>
				Done: {minutes(week.done.minutes)} · load {whole(week.done.tss)}, {week.done.count}
				{week.done.count === 1 ? 'activity' : 'activities'}.
			</p>
			<p>
				<a href={resolve(hasPlan ? '/calendar' : '/coach')}>
					{hasPlan ? 'Open the calendar' : 'Plan your weeks'}
				</a>
			</p>
		{:else}
			<p>--</p>
		{/if}
	</section>

	<section class="card" aria-labelledby="home-streak">
		<h2 id="home-streak">Streak</h2>
		{#if streak == null}
			<p>--</p>
		{:else if streak > 0}
			<p class="big">{streak} {streak === 1 ? 'week' : 'weeks'}</p>
			<p class="small">In a row with at least one activity.</p>
		{:else}
			<p>No active week yet.</p>
			<p><a href={resolve('/library')}>Pick a workout</a></p>
		{/if}
	</section>

	<section class="card" aria-labelledby="home-goal">
		<h2 id="home-goal">Goal</h2>
		{#if goal}
			<p class="big">{goalCountdown(goal, today)}</p>
			<p class="small">{goal.date}, priority {goal.priority}.</p>
		{:else}
			<p>No goal event yet.</p>
			<p><a href={resolve('/coach')}>Set a goal in Coach</a></p>
		{/if}
	</section>
</div>

<style>
	.dashboard {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: 1rem;
	}
	.card {
		padding: 1rem;
		border: 1px solid var(--color-border-soft);
		border-radius: 0.75rem;
		background: var(--color-surface);
		min-width: 0;
	}
	h2 {
		margin: 0 0 0.5rem;
		font-size: 1.05rem;
	}
	.card p {
		margin: 0.25rem 0;
	}
	.ring {
		position: relative;
		width: 7.5rem;
		margin: 0.25rem 0 0.5rem;
	}
	.ring svg {
		display: block;
		width: 100%;
	}
	.track,
	.value {
		fill: none;
		stroke-width: 10;
	}
	.track {
		stroke: var(--color-neutral-soft);
	}
	.value {
		stroke: var(--action);
		stroke-linecap: round;
	}
	.ring-value {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		margin: 0;
	}
	.number {
		font-size: 1.8rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.unit,
	.small {
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	.when {
		font-weight: 600;
	}
	.what {
		overflow-wrap: anywhere;
	}
	.big {
		font-size: 1.4rem;
		font-weight: 700;
	}
	.primary {
		min-height: 48px;
		min-width: 8rem;
		margin-top: 0.5rem;
	}
	.goals {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	.goals li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.2rem 0.5rem;
	}
	.goal-label {
		font-weight: 600;
	}
	.goal-value {
		font-variant-numeric: tabular-nums;
	}
	meter {
		grid-column: 1 / -1;
		width: 100%;
		height: 0.75rem;
	}
</style>
