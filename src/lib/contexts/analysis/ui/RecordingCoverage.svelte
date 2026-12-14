<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { RecordingCoverage } from '../application/dto';

	let {
		current,
		today,
		save
	}: {
		current: RecordingCoverage | null;
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		save: (since: string | null) => Promise<Result<RecordingCoverage | null>>;
	} = $props();

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	let declared = $state((() => current)());
	let since = $state((() => (current ? isoDate(current.since) : today))());
	let confirmed = $state(false);
	let saving = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');

	async function run(value: string | null) {
		if (saving) return;
		saving = true;
		errorMessage = successMessage = '';
		const result = await save(value);
		saving = false;
		if (!result.ok) {
			errorMessage = `Couldn’t update your recording history. ${result.error}`;
			return;
		}
		confirmed = false;
		declared = result.value;
		successMessage =
			value === null
				? 'Statement withdrawn. Coach no longer treats your history as complete.'
				: 'Statement saved. Coach rechecked your plan.';
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (confirmed && since) void run(since);
	}
</script>

<section class="coverage" aria-labelledby="coverage-heading">
	<h2 id="coverage-heading">Complete recording history</h2>
	<p>
		Some load checks, like weekly spikes and monotony, only work if Coach sees every session. Tell
		Coach the date from which you’ve recorded all your training in this app.
	</p>
	<p class="current" role="status">
		{#if declared}
			You record all your training here since <strong>{isoDate(declared.since)}</strong>.
		{:else}
			No statement yet. Coach treats your history as incomplete.
		{/if}
	</p>
	<form onsubmit={submit}>
		<label class="field">
			<span>Recording everything since</span>
			<input type="date" max={today} required bind:value={since} />
		</label>
		<label class="confirmation">
			<input type="checkbox" bind:checked={confirmed} />
			<span>Since this date, every training session I’ve done is recorded in this app.</span>
		</label>
		<div class="actions">
			<button type="submit" disabled={saving || !confirmed || !since}>
				{saving ? 'Saving...' : 'Save statement'}
			</button>
			{#if declared}
				<button type="button" class="secondary" disabled={saving} onclick={() => run(null)}>
					Withdraw statement
				</button>
			{/if}
		</div>
	</form>
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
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
