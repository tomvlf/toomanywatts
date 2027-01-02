<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { ThresholdChange, ThresholdImport } from '../application/dto';
	import { messages } from './messages';

	/** Copy cycling FTP and body weight from Intervals.icu into the dated thresholds, on request. */
	let {
		importThresholds,
		online
	}: { importThresholds: () => Promise<Result<ThresholdImport>>; online: boolean } = $props();

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

	/** True while fetching. */
	let busy = $state(false);
	/** What was new; null before the first time. */
	let outcome = $state<ThresholdImport | null>(null);
	/** What went wrong, in words. */
	let error = $state('');
	/** What happened to one value, in words. */
	const line = (label: string, unit: string, change: ThresholdChange) =>
		change.kind === 'saved'
			? m.threshold_saved(label, change.value, unit, formatDate(change.day))
			: change.kind === 'unchanged'
				? m.threshold_unchanged(label, change.value, unit)
				: m.threshold_missing(label);

	/** Fetch both values. */
	async function run() {
		busy = true;
		error = '';
		outcome = null;
		const result = await settled(() => importThresholds());
		busy = false;
		if (result.ok) outcome = result.value;
		else error = result.error;
	}
</script>

<section class="thresholds" aria-labelledby="intervals-thresholds-heading">
	<h3 id="intervals-thresholds-heading">{m.ftp_and_weight}</h3>
	<button type="button" onclick={run} disabled={busy || !online}>
		{busy ? m.loading : m.update}
	</button>
	{#if !online}<p>{m.offline}</p>{/if}
	<p role="status">
		{#if outcome}{line(m.label_ftp, 'W', outcome.ftp)}
			{line(m.label_weight, 'kg', outcome.weight)}{/if}
	</p>
	<p role="alert">{phrase(error)}</p>
</section>

<style>
	.thresholds {
		margin-block-start: 1.5rem;
	}
	button {
		min-height: 44px;
	}
</style>
