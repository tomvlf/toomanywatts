<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';

	let {
		current,
		save
	}: {
		/** Saved CR-10 rating; null or undefined when the athlete hasn't rated the session. */
		current: number | null | undefined;
		save: (sessionRpe: number | null) => Promise<Result<unknown>>;
	} = $props();

	// Borg CR-10 anchors, used by the session-RPE method (Foster).
	const anchors: Record<number, string> = {
		0: 'Rest',
		1: 'Very, very easy',
		2: 'Easy',
		3: 'Moderate',
		4: 'Somewhat hard',
		5: 'Hard',
		7: 'Very hard',
		10: 'Maximal'
	};
	const scale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

	let rating = $state<number | null>((() => current ?? null)());
	let saved = $state<number | null>((() => current ?? null)());
	let saving = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');

	async function run(value: number | null) {
		if (saving) return;
		saving = true;
		errorMessage = successMessage = '';
		const result = await save(value);
		saving = false;
		if (!result.ok) {
			errorMessage = `Couldn’t save the rating. ${result.error}`;
			return;
		}
		saved = rating = value;
		successMessage =
			value === null ? 'Rating cleared.' : 'Rating saved. Coach rechecked your plan.';
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (rating !== null) void run(rating);
	}
</script>

<section class="effort" aria-labelledby="effort-heading">
	<h2 id="effort-heading">How hard was this session?</h2>
	<p>
		Rate the whole session about 30 minutes after you finish, from 0 (rest) to 10 (maximal). Coach
		uses your ratings from the last three days to spot accumulated fatigue.
	</p>
	<p class="current">Saved rating: <strong>{saved ?? '--'}</strong></p>
	<form onsubmit={submit}>
		<fieldset>
			<legend>Session effort, 0 to 10</legend>
			<div class="scale">
				{#each scale as value (value)}
					<label class="point">
						<input
							type="radio"
							name="session-rpe"
							{value}
							aria-label={`${value}${anchors[value] ? `, ${anchors[value]}` : ''}`}
							bind:group={rating}
						/>
						<span aria-hidden="true">{value}</span>
					</label>
				{/each}
			</div>
			<p class="anchor" aria-live="polite">
				{rating === null
					? 'Choose a number.'
					: `${rating}: ${anchors[rating] ?? 'Between the labelled points'}`}
			</p>
		</fieldset>
		<div class="actions">
			<button type="submit" disabled={saving || rating === null || rating === saved}>
				{saving ? 'Saving...' : 'Save rating'}
			</button>
			{#if saved !== null}
				<button type="button" class="secondary" disabled={saving} onclick={() => run(null)}>
					Clear rating
				</button>
			{/if}
		</div>
	</form>
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
	{#if successMessage}<p class="feedback" role="status" aria-live="polite">{successMessage}</p>{/if}
</section>

<style>
	.effort {
		margin-block: 1.5rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.effort h2 {
		font-size: clamp(1.2rem, 3.5vw, 1.5rem);
	}
	.effort p {
		max-width: 62ch;
	}
	fieldset {
		margin: 0 0 1rem;
		padding: 0;
		border: 0;
		max-width: 34rem;
	}
	legend {
		font-weight: 650;
		margin-bottom: 0.4rem;
	}
	.scale {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(2.75rem, 1fr));
		gap: 0.25rem;
	}
	.point {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 48px;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 6px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.point input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.point:has(input:checked) {
		background: var(--color-ok);
		border-color: var(--color-ok-strong);
		color: var(--color-on-action);
	}
	.point:has(input:focus-visible) {
		outline: 3px solid var(--action);
		outline-offset: 2px;
	}
	.anchor {
		margin: 0.4rem 0 0;
		color: var(--color-muted);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
	.feedback {
		font-weight: 600;
	}
</style>
