<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Estimates the threshold heart rate from earlier activities. Nothing is saved until the athlete
chooses it.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type {
		EstimatedHrInput,
		EstimatedHrOutcome,
		HrEstimate,
		HrEstimates
	} from '../application/dto';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

	let {
		sport,
		label,
		estimate,
		record,
		saved
	}: {
		/** The sport. */
		sport: SportId;
		/** The name of the sport. */
		label: string;
		/** Read the estimates; nothing is saved by reading. */
		estimate: (sport: SportId) => Promise<Result<HrEstimates>>;
		/** Saves an estimate. */
		record: (input: EstimatedHrInput) => Promise<Result<EstimatedHrOutcome>>;
		/** Reload the history after a save. */
		saved: () => Promise<void>;
	} = $props();

	/** Null until the athlete asks; estimates are shown, never saved unasked. */
	let estimates = $state.raw<HrEstimates | null>(null);
	/** True while the estimates are being worked out. */
	let reading = $state(false);
	/** True while an estimate is saved; the buttons are then off. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** What went well, in words. */
	let successMessage = $state('');

	/** Works out the estimates. */
	async function find() {
		if (reading || busy) return;
		errorMessage = successMessage = '';
		reading = true;
		const result = await estimate(sport);
		reading = false;
		if (result.ok) estimates = result.value;
		else errorMessage = result.error;
	}

	/** Saves the estimate the athlete chose. */
	async function keep(item: HrEstimate) {
		if (busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await settled(() =>
			record({ sport, effectiveFrom: item.effectiveFrom, hr: item.hr })
		);
		busy = false;
		if (!result.ok) {
			errorMessage = result.error;
			return;
		}
		const date = formatDate(item.effectiveFrom, 'date', 'UTC');
		successMessage = result.value.saved ? m.saved_hr(label, item.hr, date) : m.kept_value(date);
		estimates = null;
		await saved();
	}
</script>

<div class="estimates" role="group" aria-labelledby="hr-estimate-heading">
	<h3 id="hr-estimate-heading">{m.estimate_threshold_hr}</h3>
	{#if estimates === null}
		<button type="button" class="secondary" disabled={reading || busy} onclick={find}>
			{reading ? m.loading : m.estimate}
		</button>
	{:else}
		{#if estimates.atFtp}
			<h4>{m.heart_rate_at_ftp}</h4>
			{#if estimates.atFtp.ok}
				{const item = $derived(estimates.atFtp.value)}
				<p>{item.hr} bpm · {item.ftp} W · {m.stretches_count(item.points)} · r² {item.r2}</p>
				<button type="button" disabled={busy} onclick={() => keep(item)}>
					{m.save_hr(item.hr)}
				</button>
			{:else}
				<p role="status">{phrase(estimates.atFtp.error)}</p>
			{/if}
		{/if}

		{#if estimates.atPace}
			<h4>{m.heart_rate_at_threshold_pace}</h4>
			{#if estimates.atPace.ok}
				{const item = $derived(estimates.atPace.value)}
				<p>
					{item.hr} bpm · {formatPace(item.paceSeconds)} · {m.stretches_count(item.points)} · r² {item.r2}
				</p>
				<button type="button" disabled={busy} onclick={() => keep(item)}>
					{m.save_hr(item.hr)}
				</button>
			{:else}
				<p role="status">{phrase(estimates.atPace.error)}</p>
			{/if}
		{/if}

		<h4>{m.best_20_minutes}</h4>
		{#if estimates.bestTwenty.ok}
			{const item = $derived(estimates.bestTwenty.value)}
			<p>
				{item.hr} bpm · {m.pct_of_best_hr(item.bestHr)} · {formatDate(
					item.effectiveFrom,
					'date',
					'UTC'
				)}
			</p>
			<button type="button" disabled={busy} onclick={() => keep(item)}>
				{m.save_hr(item.hr)}
			</button>
		{:else}
			<p role="status">{phrase(estimates.bestTwenty.error)}</p>
		{/if}
		<div class="row-actions">
			<button type="button" class="secondary" disabled={busy} onclick={() => (estimates = null)}>
				{m.discard}
			</button>
		</div>
	{/if}
	{#if errorMessage}<p class="feedback" role="alert">{phrase(errorMessage)}</p>{/if}
	{#if successMessage}<p class="feedback" role="status" aria-live="polite">{successMessage}</p>{/if}
</div>

<style>
	h4 {
		margin: 1.25rem 0 0.5rem;
		font-size: 1rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	.secondary {
		background: var(--color-surface);
		color: var(--action);
		border-color: var(--action);
	}
	.row-actions {
		margin-top: 1rem;
	}
	.feedback {
		font-weight: 600;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
