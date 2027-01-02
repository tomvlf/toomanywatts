<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import { resetToken } from '../application/dto';
	import { messages } from './messages';

	/** Deletes every plan, after the athlete has typed a word to confirm it. */
	let { resetPlan }: { resetPlan: (confirmation: string) => Promise<Result<number>> } = $props();
	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The word the athlete typed. */
	let confirmation = $state('');
	/** True while the plans are deleted; the button is then off. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');

	/** Deletes the plans when the word is right. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = '';
		const result = await settled(() => resetPlan(confirmation));
		confirmation = '';
		busy = false;
		if (!result.ok) error = result.error;
	}
</script>

<section aria-labelledby="reset-plan-heading">
	<h2 id="reset-plan-heading">{m.reset_coaching_plan}</h2>
	<p id="reset-plan-warning">
		{m.reset_warning}
	</p>
	<form onsubmit={submit}>
		<label>
			{m.type_to_confirm(resetToken)}
			<input
				bind:value={confirmation}
				aria-describedby="reset-plan-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>{busy ? m.resetting : m.reset_plan}</button>
	</form>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	form {
		display: grid;
		gap: 0.75rem;
		justify-items: start;
	}
	label {
		font-weight: 600;
	}
	input {
		display: block;
		margin-top: 0.35rem;
	}
	button,
	input {
		min-height: 44px;
	}
	button {
		padding: 0.65rem 1rem;
	}
	button:disabled {
		opacity: 0.75;
		cursor: wait;
	}
	:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
	}
</style>
