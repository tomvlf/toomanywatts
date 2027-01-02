<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Asks since when every session is in the app. Only then does a day without an activity surely mean
rest.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { RecordingCoverage } from '../application/dto';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

	let {
		current,
		today,
		save
	}: {
		/** The date that was given; null when there is none. */
		current: RecordingCoverage | null;
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		/** Saves the date, or takes it back. */
		save: (since: string | null) => Promise<Result<RecordingCoverage | null>>;
	} = $props();

	/** A moment as a date, such as 2026-12-26. */
	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	/** The date that is stored. */
	let declared = $state((() => current)());
	/** The date in the box. */
	let since = $state((() => (current ? isoDate(current.since) : today))());
	/** Whether the athlete confirmed that nothing is missing. */
	let confirmed = $state(false);
	/** True while it is being saved; the buttons are then off. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** What went well, in words. */
	let successMessage = $state('');

	/** Saves the date or takes it back, and tells how it went. */
	async function run(value: string | null) {
		if (saving) return;
		saving = true;
		errorMessage = successMessage = '';
		const result = await settled(() => save(value));
		saving = false;
		if (!result.ok) {
			errorMessage = m.couldnt_update_history(result.error);
			return;
		}
		confirmed = false;
		declared = result.value;
		successMessage = value === null ? m.withdrawn : m.saved_dot;
	}

	/** Saves the date in the box. */
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (confirmed && since) void run(since);
	}
</script>

<section class="coverage" aria-labelledby="coverage-heading">
	<h2 id="coverage-heading">{m.complete_recording_history}</h2>
	<p class="current" role="status">
		{#if declared}
			{m.since} <strong>{formatDate(declared.since, 'date', 'UTC')}</strong>
		{:else}
			--
		{/if}
	</p>
	<form onsubmit={submit}>
		<label class="field">
			<span>{m.since}</span>
			<input type="date" max={today} required bind:value={since} />
		</label>
		<label class="confirmation">
			<input type="checkbox" bind:checked={confirmed} />
			<span>{m.every_session_recorded}</span>
		</label>
		<div class="actions">
			<button type="submit" disabled={saving || !confirmed || !since}>
				{saving ? m.saving : m.save}
			</button>
			{#if declared}
				<button type="button" class="secondary" disabled={saving} onclick={() => run(null)}>
					{m.withdraw}
				</button>
			{/if}
		</div>
	</form>
	{#if errorMessage}<p class="feedback" role="alert">{phrase(errorMessage)}</p>{/if}
	{#if successMessage}<p class="feedback" role="status" aria-live="polite">{successMessage}</p>{/if}
</section>

<style>
	.coverage {
		margin-top: 2rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.coverage h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.coverage p {
		max-width: 62ch;
	}
	.field {
		display: grid;
		gap: 0.3rem;
		max-width: 16rem;
		font-weight: 650;
	}
	.field input {
		min-height: 48px;
		padding: 0.4rem 0.6rem;
		font: inherit;
	}
	.confirmation {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 48px;
		margin-block: 0.75rem;
		max-width: 62ch;
		cursor: pointer;
	}
	.confirmation input {
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
		accent-color: var(--color-ok);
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
