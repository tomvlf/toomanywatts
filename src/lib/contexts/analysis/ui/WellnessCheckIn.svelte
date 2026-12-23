<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { WellnessCheckIn } from '../application/dto';
	import type { WellnessAnswers } from '../application/use-cases/monitoring/RecordWellnessCheckIn';

	/**
	 * The prototype's check-in form: four questions, seven 44 px buttons each,
	 * one Save. No per-question Clear, no extra lines; the sheet around it
	 * carries the title and closes on a saved answer.
	 */
	let {
		current,
		save,
		onsaved
	}: {
		/** Today's saved check-in, or null before the first answer of the day. */
		current: WellnessCheckIn | null;
		save: (answers: WellnessAnswers) => Promise<Result<unknown>>;
		/** Called after a successful save; the route closes the sheet. */
		onsaved?: () => void;
	} = $props();

	// Hooper items: 1 is always the best answer, 7 the worst.
	const questions = [
		{ key: 'sleep', label: 'How well did you sleep?', low: 'Very well', high: 'Very badly' },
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
	const answered = $derived(Object.values(answers).some((value) => value !== null));

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving || !answered) return;
		saving = true;
		errorMessage = '';
		const result = await save({ ...answers });
		saving = false;
		if (result.ok) onsaved?.();
		else errorMessage = `Couldn’t save your check-in. ${result.error}`;
	}
</script>

<form class="wellness" onsubmit={submit}>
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
		</fieldset>
	{/each}
	<button type="submit" class="go" disabled={saving || !answered}>
		{saving ? 'Saving…' : 'Save'}
	</button>
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
</form>

<style>
	.wellness {
		display: grid;
		gap: 0.7rem;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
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
		min-width: 44px;
		min-height: 44px;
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
	.go {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		min-height: 54px;
		padding: 0 1.25rem;
		border-radius: 16px;
		background: var(--action);
		color: var(--color-on-action);
		font-size: 1.125rem;
		font-weight: 700;
		border: 0;
		cursor: pointer;
	}
	.go:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.feedback {
		font-weight: 600;
		margin: 0;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.point {
			transition: background-color 120ms ease-out;
		}
	}
</style>
