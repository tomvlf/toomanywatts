<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Estimates the threshold pace from earlier runs. Nothing is saved until the athlete chooses it.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type {
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		CssEstimate,
		PaceEstimate,
		PaceEstimates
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
		estimate: (sport: SportId) => Promise<Result<PaceEstimates>>;
		/** Saves an estimate. */
		record: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
		/** Reload the history after a save. */
		saved: () => Promise<void>;
	} = $props();

	/** Null until the athlete asks; estimates are shown, never saved unasked. */
	let estimates = $state.raw<PaceEstimates | null>(null);
	/** The number of the chosen test run. */
	let chosenTest = $state(0);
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
		if (result.ok) {
			estimates = result.value;
			chosenTest = 0;
		} else errorMessage = result.error;
	}

	/** Saves the estimate the athlete chose. */
	async function keep(item: PaceEstimate | CssEstimate) {
		if (busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await settled(() =>
			record({
				sport,
				effectiveFrom: item.effectiveFrom,
				paceSeconds: item.paceSeconds
			})
		);
		busy = false;
		if (!result.ok) {
			errorMessage = result.error;
			return;
		}
		const date = formatDate(item.effectiveFrom, 'date', 'UTC');
		successMessage = result.value.saved
			? m.saved_pace(label, formatPace(item.paceSeconds, sport === 'swim' ? 100 : 1000), date)
			: m.kept_value(date);
		estimates = null;
		await saved();
	}
</script>

<div class="estimates" role="group" aria-labelledby="pace-estimate-heading">
	<h3 id="pace-estimate-heading">{m.estimate_pace}</h3>
	{#if estimates === null}
		<button type="button" class="secondary" disabled={reading || busy} onclick={find}>
			{reading ? m.loading : m.estimate}
		</button>
	{:else}
		{#if sport === 'swim' && estimates.css}
			<h4>{m.css_title}</h4>
			{#if estimates.css.ok}
				{const item = $derived(estimates.css.value)}
				<p>{formatPace(item.paceSeconds, 100)}</p>
				<p>
					{m.css_basis(
						item.basis.map((effort) => `${effort.metres} m · ${formatDate(effort.at)}`).join(' + ')
					)}
				</p>
				<button type="button" disabled={busy} onclick={() => keep(item)}>
					{m.save_pace(formatPace(item.paceSeconds, 100))}
				</button>
			{:else}
				<p role="status">{phrase(estimates.css.error)}</p>
			{/if}
		{:else}
			<h4>{m.critical_speed}</h4>
			{#if estimates.criticalSpeed.ok}
				{const item = $derived(estimates.criticalSpeed.value)}
				<p>{formatPace(item.paceSeconds)} · D′ {item.dPrimeMetres} m</p>
				<button type="button" disabled={busy} onclick={() => keep(item)}>
					{m.save_pace(formatPace(item.paceSeconds))}
				</button>
			{:else}
				<p role="status">{phrase(estimates.criticalSpeed.error)}</p>
			{/if}

			<h4>{m.test_30min}</h4>
			{#if estimates.tests.length}
				<label class="field">
					<span>{m.test_run}</span>
					<select bind:value={chosenTest} disabled={busy}>
						{#each estimates.tests as test, index (test.basis[0].recordingId)}
							<option value={index}>
								{formatDate(test.basis[0].at)} · {formatPace(test.paceSeconds)}
							</option>
						{/each}
					</select>
				</label>
				<button type="button" disabled={busy} onclick={() => keep(estimates!.tests[chosenTest])}>
					{m.save}
				</button>
			{:else}
				<p role="status">{m.no_30min_run}</p>
			{/if}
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
	.field {
		display: grid;
		gap: 0.3rem;
		max-width: 22rem;
		margin-bottom: 0.75rem;
		font-weight: 650;
	}
	select {
		min-height: 48px;
		font: inherit;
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
