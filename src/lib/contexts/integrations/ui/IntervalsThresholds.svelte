<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { ThresholdChange, ThresholdImport } from '../application/dto';

	/** Copy cycling FTP and body weight from Intervals.icu into the dated thresholds, on request. */
	let {
		importThresholds,
		online
	}: { importThresholds: () => Promise<Result<ThresholdImport>>; online: boolean } = $props();

	let busy = $state(false);
	let outcome = $state<ThresholdImport | null>(null);
	let error = $state('');

	const formatDay = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
	const line = (label: string, unit: string, change: ThresholdChange) =>
		change.kind === 'saved'
			? `${label} ${change.value} ${unit} saved from ${formatDay(change.day)}.`
			: change.kind === 'unchanged'
				? `${label} ${change.value} ${unit} is already in your thresholds.`
				: `Intervals.icu has no ${label.toLowerCase()}.`;

	async function run() {
		busy = true;
		error = '';
		outcome = null;
		const result = await importThresholds();
		busy = false;
		if (result.ok) outcome = result.value;
		else error = result.error;
	}
</script>

<section class="thresholds" aria-labelledby="intervals-thresholds-heading">
	<h3 id="intervals-thresholds-heading">FTP and weight</h3>
	<p>
		Copies your cycling FTP (as of today) and your latest body weight from the last 90 days (as of
		the day you weighed) into your dated thresholds on Athlete. Values you already have are left as
		they are.
	</p>
	<button type="button" onclick={run} disabled={busy || !online}>
		{busy ? 'Reading Intervals.icu...' : 'Update FTP and weight'}
	</button>
	{#if !online}<p>Updating needs a connection.</p>{/if}
	<p role="status">
		{#if outcome}{line('FTP', 'W', outcome.ftp)} {line('Weight', 'kg', outcome.weight)}{/if}
	</p>
	<p role="alert">{error}</p>
</section>

<style>
	.thresholds {
		margin-block-start: 1.5rem;
	}
	button {
		min-height: 44px;
	}
</style>
