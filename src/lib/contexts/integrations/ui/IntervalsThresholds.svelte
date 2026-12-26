<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import type { ThresholdChange, ThresholdImport } from '../application/dto';

	/** Copy cycling FTP and body weight from Intervals.icu into the dated thresholds, on request. */
	let {
		importThresholds,
		online
	}: { importThresholds: () => Promise<Result<ThresholdImport>>; online: boolean } = $props();

	/** True while fetching. */
	let busy = $state(false);
	/** What was new; null before the first time. */
	let outcome = $state<ThresholdImport | null>(null);
	/** What went wrong, in words. */
	let error = $state('');
	/** What happened to one value, in words. */
	const line = (label: string, unit: string, change: ThresholdChange) =>
		change.kind === 'saved'
			? `${label} ${change.value} ${unit} saved from ${formatDate(change.day)}.`
			: change.kind === 'unchanged'
				? `${label} ${change.value} ${unit} is already in your thresholds.`
				: `Intervals.icu has no ${label.toLowerCase()}.`;

	/** Fetch both values. */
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
	<button type="button" onclick={run} disabled={busy || !online}>
		{busy ? 'Loading…' : 'Update'}
	</button>
	{#if !online}<p>Offline</p>{/if}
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
