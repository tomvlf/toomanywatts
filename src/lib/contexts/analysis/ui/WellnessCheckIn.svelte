<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { WellnessCheckIn } from '../application/dto';
	import type { WellnessAnswers } from '../application/use-cases/monitoring/RecordWellnessCheckIn';

	let {
		current,
		save
	}: {
		/** Today's saved check-in, or null before the first answer of the day. */
		current: WellnessCheckIn | null;
		save: (answers: WellnessAnswers) => Promise<Result<unknown>>;
	} = $props();

	// Hooper items: 1 is always the best answer, 7 the worst.
	const questions = [
		{
			key: 'sleep',
			label: 'How well did you sleep?',
			low: 'Very, very good',
			high: 'Very, very bad'
		},
		{ key: 'fatigue', label: 'How tired are you?', low: 'Not at all', high: 'Extremely' },
		{ key: 'stress', label: 'How stressed are you?', low: 'Not at all', high: 'Extremely' },
		{ key: 'soreness', label: 'How sore are your muscles?', low: 'Not at all', high: 'Extremely' }
	] as const;
	const scale = [1, 2, 3, 4, 5, 6, 7];

	// Seed the form once from the saved answers; later edits stay local until saved.
	const initial = (() => current)();
	let answers = $state<{ -readonly [K in keyof WellnessAnswers]: WellnessAnswers[K] }>({
		sleep: initial?.sleep ?? null,
		fatigue: initial?.fatigue ?? null,
		stress: initial?.stress ?? null,
		soreness: initial?.soreness ?? null
	});
	let saving = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');
	const answered = $derived(Object.values(answers).some((value) => value !== null));

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving || !answered) return;
		saving = true;
		errorMessage = successMessage = '';
		const result = await save({ ...answers });
		saving = false;
		if (result.ok) successMessage = 'Check-in saved. Coach rechecked today’s session.';
		else errorMessage = `Couldn’t save your check-in. ${result.error}`;
	}
</script>

<section class="wellness" aria-labelledby="wellness-heading">
	<h2 id="wellness-heading">How do you feel today?</h2>
	<p>
		Answer from 1 (best) to 7 (worst). High soreness or a high total can make Coach swap today’s
		hard session for an easy one. Skip any question you’d rather not answer.
	</p>
	<form onsubmit={submit}>
		{#each questions as question (question.key)}
			<fieldset>
				<legend>{question.label}</legend>
				<div class="scale">
					{#each scale as value (value)}
						<label class="point">
							<input
								type="radio"
								name={question.key}
								{value}
								aria-label={`${value} of 7${value === 1 ? `, ${question.low}` : value === 7 ? `, ${question.high}` : ''}`}
								bind:group={answers[question.key]}
							/>
							<span aria-hidden="true">{value}</span>
						</label>
					{/each}
				</div>
				<div class="ends" aria-hidden="true">
					<span>{question.low}</span><span>{question.high}</span>
				</div>
				{#if answers[question.key] !== null}
					<button type="button" class="link" onclick={() => (answers[question.key] = null)}>
						Clear answer
					</button>
				{/if}
			</fieldset>
		{/each}
		<button type="submit" disabled={saving || !answered}>
			{saving ? 'Saving check-in...' : 'Save check-in'}
		</button>
	</form>
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
	{#if successMessage}<p class="feedback" role="status" aria-live="polite">{successMessage}</p>{/if}
	<p class="limit">
		This is a training check, not a health assessment. If you feel unwell, rest and get medical
		advice.
	</p>
</section>

<style>
	.wellness {
		margin-top: 2rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.wellness h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.wellness > p {
		max-width: 62ch;
	}
	fieldset {
		margin: 0 0 1.25rem;
		padding: 0;
		border: 0;
		max-width: 28rem;
	}
	legend {
		font-weight: 650;
		margin-bottom: 0.4rem;
	}
	.scale {
		display: grid;
		grid-template-columns: repeat(7, minmax(2.75rem, 1fr));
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
	.ends {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 0.25rem;
		color: var(--color-muted);
		font-size: 0.9rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	.link {
		min-height: 44px;
		padding: 0.25rem 0;
		border: 0;
		background: none;
		color: var(--action);
		text-decoration: underline;
		cursor: pointer;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
	.feedback {
		max-width: 62ch;
		font-weight: 600;
	}
	.limit {
		color: var(--color-muted);
		font-size: 0.95rem;
	}
	@media (prefers-reduced-motion: no-preference) {
		.point {
			transition: background-color 120ms ease-out;
		}
	}
</style>
