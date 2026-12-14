<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type {
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		PaceEstimate,
		PaceEstimates
	} from '../application/dto';

	let {
		sport,
		label,
		estimate,
		record,
		saved
	}: {
		sport: SportId;
		label: string;
		/** Read the estimates; nothing is saved by reading. */
		estimate: (sport: SportId) => Promise<Result<PaceEstimates>>;
		record: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
		/** Reload the history after a save. */
		saved: () => Promise<void>;
	} = $props();

	/** Null until the athlete asks; estimates are shown, never saved unasked. */
	let estimates = $state.raw<PaceEstimates | null>(null);
	let chosenTest = $state(0);
	let reading = $state(false);
	let busy = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	const minutes = (seconds: number) => `${seconds / 60} min`;

	async function find() {
		if (reading || busy) return;
		errorMessage = successMessage = '';
		reading = true;
		const result = await estimate(sport);
		reading = false;
		if (result.ok) {
			estimates = result.value;
			chosenTest = 0;
		} else errorMessage = `Couldn’t estimate threshold pace from your runs. ${result.error}`;
	}

	async function keep(item: PaceEstimate) {
		if (busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await record({
			sport,
			effectiveFrom: item.effectiveFrom,
			paceSeconds: item.paceSeconds
		});
		busy = false;
		if (!result.ok) {
			errorMessage = `Couldn’t save the estimate. ${result.error}`;
			return;
		}
		const date = isoDate(item.effectiveFrom);
		successMessage = result.value.saved
			? `Saved an estimated ${label} threshold pace of ${formatPace(item.paceSeconds)} from ${date}. Load for those activities is recalculated in the background.`
			: `Kept the threshold pace you typed for ${date}; the estimate was not saved.`;
		estimates = null;
		await saved();
	}
</script>

<div class="estimates">
	<h3>Estimate threshold pace from your runs</h3>
	<p>
		Two sources, both from GPS speed without hill adjustment and rounded to the slower second.
		Critical speed fits your best 5-, 10- and 20-minute paces of the last 90 days; it needs at least
		two of them and real hard efforts. Or choose a run as your 30-minute test: its best 30-minute
		pace is used. Nothing is saved until you choose an estimate.
	</p>
	{#if estimates === null}
		<button type="button" class="secondary" disabled={reading || busy} onclick={find}>
			{reading ? 'Reading runs...' : 'Find pace estimates'}
		</button>
	{:else}
		<h4>Critical speed</h4>
		{#if estimates.criticalSpeed.ok}
			{@const item = estimates.criticalSpeed.value}
			<p>
				{formatPace(item.paceSeconds)} (D′ {item.dPrimeMetres} m), from
				{#each item.basis as basis, index (basis.seconds)}
					{index ? (index === item.basis.length - 1 ? ' and ' : ', ') : ''}{minutes(basis.seconds)}
					at {formatPace(basis.paceSeconds)} on {isoDate(basis.at)}
				{/each}.
			</p>
			<button type="button" disabled={busy} onclick={() => keep(item)}>
				Save {formatPace(item.paceSeconds)} from {isoDate(item.effectiveFrom)}
			</button>
		{:else}
			<p role="status">{estimates.criticalSpeed.error}</p>
		{/if}

		<h4>30-minute test</h4>
		{#if estimates.tests.length}
			<label class="field">
				<span>Run you did as a 30-minute test</span>
				<select bind:value={chosenTest} disabled={busy}>
					{#each estimates.tests as test, index (test.basis[0].recordingId)}
						<option value={index}>
							{isoDate(test.basis[0].at)}: best 30 min {formatPace(test.paceSeconds)}
						</option>
					{/each}
				</select>
			</label>
			<button type="button" disabled={busy} onclick={() => keep(estimates!.tests[chosenTest])}>
				Save this test’s pace
			</button>
		{:else}
			<p role="status">
				No {label} activity in the last 90 days has 30 continuous minutes of pace.
			</p>
		{/if}
		<div class="row-actions">
			<button type="button" class="secondary" disabled={busy} onclick={() => (estimates = null)}>
				Discard
			</button>
		</div>
	{/if}
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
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
