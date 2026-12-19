<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { loadLabel, sportLabel, type CoachDecision } from '../application/dto';

	// Use the audited UTC date and selection together. A withheld session must not
	// reappear through a separate calendar lookup in the browser's time zone.
	// The workout title comes from the app shell by stable ID; Coaching never copies workouts.
	let {
		decision,
		openSession,
		workout = null
	}: {
		decision: CoachDecision;
		openSession: (planId: string, sessionId: string) => void;
		workout?: { id: string; title: string | null; error: string | null } | null;
	} = $props();
	const current = $derived(
		decision.session && workout?.id === decision.session.workoutId ? workout : null
	);
</script>

<section class="today" aria-labelledby="today-heading">
	<div class="sign">
		<p class="today-date"><time datetime={decision.date}>{decision.date}</time></p>
		<h2 id="today-heading">Today's recommendation</h2>
		{#if decision.session}
			<h3>
				{sportLabel(decision.session.sport)} · {decision.session.intensity === 'hard'
					? 'Planned hard session'
					: 'Planned easy session'}
			</h3>
			<p class="prescription">
				{decision.session.minutes} minutes
				<span>
					{loadLabel(decision.session.loadMethod)}: {decision.session.estimatedTss ?? '--'}
				</span>
			</p>
			<p class="workout-reference">
				<a href={resolve('/workout/[id]', { id: decision.session.workoutId })}>
					{current?.title ?? 'Open the prescribed workout'}
				</a>
				{#if current?.error}
					<small role="status">Workout details unavailable: {current.error}</small>
				{/if}
			</p>
			<button onclick={() => decision.session && openSession(decision.planId, decision.session.id)}>
				Record planned session
			</button>
		{:else}
			<h3>No workout scheduled</h3>
			<p class="rest">A rest day is part of the plan; no make-up work is added.</p>
		{/if}
	</div>
	<p class="confidence">Confidence: {decision.confidence}</p>

	<h3 class="why-heading">Why</h3>
	<ul class="rules">
		{#each decision.appliedRules as rule (rule.id)}
			<li>
				<strong>{rule.id}</strong>
				<p>{rule.explanation}</p>
			</li>
		{/each}
	</ul>
</section>

<style>
	.today {
		margin: 1.5rem 0;
	}
	/* A road sign: the action colour with an inset border in the text colour on it. */
	.sign {
		background: var(--action);
		color: var(--color-on-action);
		border-radius: 14px;
		padding: 1rem clamp(1rem, 3vw, 1.6rem) 1.2rem;
		box-shadow:
			inset 0 0 0 3px var(--action),
			inset 0 0 0 5px var(--color-on-action);
	}
	.sign h2,
	.sign h3 {
		color: var(--color-on-action);
	}
	.sign button {
		margin-top: 0.75rem;
		min-height: 48px;
		padding: 0.55rem 1.2rem;
		border: 0;
		border-radius: 10px;
		background: var(--color-on-action);
		color: var(--action);
		font: inherit;
		font-weight: 750;
		cursor: pointer;
	}
	.sign button:focus-visible {
		outline: 3px solid var(--color-on-action);
		outline-offset: 3px;
	}
	.today-date,
	.workout-reference,
	.rest {
		font-size: 0.95rem;
		font-variant-numeric: tabular-nums;
	}
	.confidence {
		color: var(--color-muted);
		font-size: 0.95rem;
	}
	.workout-reference a {
		font-weight: 650;
		color: var(--color-on-action);
	}
	.workout-reference a:focus-visible {
		outline-color: var(--color-on-action);
	}
	.workout-reference small {
		display: block;
	}
	.today-date {
		margin: 0 0 0.2rem;
	}
	h2 {
		font-size: 1rem;
		font-weight: 650;
		margin: 0;
	}
	.sign h3 {
		font-size: clamp(1.35rem, 4vw, 1.8rem);
		margin: 0.2rem 0 0.3rem;
	}
	h3 {
		margin: 1rem 0 0.4rem;
	}
	.prescription {
		font-size: 1.3rem;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
		margin: 0;
	}
	.prescription span {
		display: inline-block;
		margin-inline-start: 0.75rem;
		font-size: 1rem;
		font-weight: 500;
	}
	.confidence {
		margin: 0.5rem 0;
		text-transform: capitalize;
	}
	.why-heading {
		margin-top: 1.5rem;
	}
	.rules {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rules li {
		padding: 0.5rem 0;
		font-size: 0.92rem;
		border-top: 1px solid var(--color-border);
	}
	.rules strong {
		font-size: 0.9rem;
		color: var(--action);
	}
	.rules p {
		margin: 0.25rem 0 0;
	}
</style>
