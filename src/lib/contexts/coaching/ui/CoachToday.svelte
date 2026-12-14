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
			<span>{loadLabel(decision.session.loadMethod)}: {decision.session.estimatedTss ?? '--'}</span>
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
	{/if}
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
		margin: 2rem 0;
		padding: 1.25rem clamp(1rem, 3vw, 2rem);
		border-block: 1px solid var(--color-border);
		border-inline-start: 5px solid var(--action);
		background: var(--color-surface);
	}
	.today-date,
	.confidence,
	.workout-reference {
		color: var(--color-muted);
		font-size: 0.95rem;
		font-variant-numeric: tabular-nums;
	}
	.workout-reference a {
		font-weight: 650;
	}
	.workout-reference small {
		display: block;
	}
	.today-date {
		margin: 0 0 0.3rem;
	}
	h2 {
		font-size: clamp(1.45rem, 4vw, 2rem);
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
		padding: 0.8rem 0;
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
