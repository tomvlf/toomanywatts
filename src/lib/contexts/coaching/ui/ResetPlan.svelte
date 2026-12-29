<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import { resetToken } from '../application/dto';

	/** Deletes every plan, after the athlete has typed a word to confirm it. */
	let { resetPlan }: { resetPlan: (confirmation: string) => Promise<Result<number>> } = $props();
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
		const result = await resetPlan(confirmation);
		confirmation = '';
		busy = false;
		if (!result.ok) error = result.error;
	}
</script>

<section aria-labelledby="reset-plan-heading">
	<h2 id="reset-plan-heading">Reset coaching plan</h2>
	<p id="reset-plan-warning">
		Deletes every saved coaching plan and its history from this device. Activities, thresholds and
		settings stay. If this plan was synced to Intervals.icu, its calendar events are deleted there
		right away — offline or mid-ride, on the next sync.
	</p>
	<form onsubmit={submit}>
		<label>
			Type {resetToken} to confirm
			<input
				bind:value={confirmation}
				aria-describedby="reset-plan-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>{busy ? 'Resetting…' : 'Reset plan'}</button>
	</form>
	{#if error}<p role="alert">{error}</p>{/if}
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
