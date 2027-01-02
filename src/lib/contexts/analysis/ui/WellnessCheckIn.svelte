<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { WellnessCheckIn } from '../application/dto';
	import type { WellnessAnswers } from '../application/use-cases/monitoring/RecordWellnessCheckIn';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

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
		/** Saves the answers. */
		save: (answers: WellnessAnswers) => Promise<Result<unknown>>;
		/** Called after a successful save; the route closes the sheet. */
		onsaved?: () => void;
	} = $props();

	// Hooper items: 1 is always the best answer, 7 the worst.
	const questions = [
		{ key: 'sleep', label: m.wellness_sleep, low: m.very_well, high: m.very_badly },
		{ key: 'fatigue', label: m.wellness_fatigue, low: m.not_at_all, high: m.extremely },
		{ key: 'stress', label: m.wellness_stress, low: m.not_at_all, high: m.extremely },
		{ key: 'soreness', label: m.wellness_soreness, low: m.not_at_all, high: m.extremely }
	] as const;
	/** The numbers to choose from. */
	const scale = [1, 2, 3, 4, 5, 6, 7];

	// Seed the form once from the saved answers; later edits stay local until saved.
	const initial = (() => current)();
	/** The answers so far; null where nothing was chosen. */
	let answers = $state<{ -readonly [K in keyof WellnessAnswers]: WellnessAnswers[K] }>({
		sleep: initial?.sleep ?? null,
		fatigue: initial?.fatigue ?? null,
		stress: initial?.stress ?? null,
		soreness: initial?.soreness ?? null
	});
	/** True while the answers are being saved; the button is then off. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** Whether at least one question was answered. */
	const answered = $derived(Object.values(answers).some((value) => value !== null));

	/** Saves the answers. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving || !answered) return;
		saving = true;
		errorMessage = '';
		const result = await settled(() => save({ ...answers }));
		saving = false;
		if (result.ok) onsaved?.();
		else errorMessage = m.couldnt_save_checkin(result.error);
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
							aria-label={m.scale_aria(value, question.low, question.high)}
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
		{saving ? m.saving : m.save}
	</button>
	{#if errorMessage}<p class="feedback" role="alert">{phrase(errorMessage)}</p>{/if}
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
		background: var(--color-text);
		border-color: var(--color-text);
		color: var(--color-surface);
	}
	.point:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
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
		width: 100%;
	}
	.feedback {
		font-weight: 600;
		margin: 0;
	}
	:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.point {
			transition: background-color 120ms ease-out;
		}
	}
</style>
