<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { bus } from '$lib/composition';
	import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
	import type { Result } from '$lib/shared-kernel/types';

	let {
		importActivities
	}: {
		/** Bound import use case; the page owns composition and the outdoor app. */
		importActivities: (source: ImportSource) => Promise<Result<ImportSummary>>;
	} = $props();

	let busy = $state(false);
	let progress = $state('');
	let summary = $state<ImportSummary | null>(null);
	let error = $state('');

	/** Pick a Strava bulk export or one activity file; the chosen upload stays local. */
	async function pick(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		input.value = '';
		error = '';
		summary = null;
		progress = '';
		// The codec limit, checked before reading the file into memory.
		if (file.size > 268_435_456) {
			error = 'That file is larger than 256 MiB. Import a smaller one.';
			return;
		}
		busy = true;
		const stop = bus.on('ImportProgress', ({ done, total }) => {
			progress = `Processing ${done} of ${total} activities...`;
		});
		try {
			const bytes = new Uint8Array(await file.arrayBuffer());
			const source: ImportSource = file.name.toLowerCase().endsWith('.zip')
				? { zip: bytes }
				: { file: { name: file.name, bytes } };
			const result = await importActivities(source);
			if (result.ok) summary = result.value;
			else error = result.error;
		} catch (cause) {
			error = `Cannot read that file: ${String(cause)}`;
		} finally {
			stop();
			progress = '';
			busy = false;
		}
	}

	/** One line of honest counts; absent categories are not reported as zero. */
	const summaryLine = $derived(
		summary
			? [
					`${summary.imported} imported`,
					...(summary.duplicates ? [`${summary.duplicates} duplicates skipped`] : []),
					...(summary.skipped ? [`${summary.skipped} skipped`] : []),
					...(summary.failed ? [`${summary.failed} failed`] : [])
				].join(', ')
			: ''
	);
</script>

<section aria-labelledby="import-heading">
	<h2 id="import-heading">Import activities</h2>
	<p>
		Choose a Strava bulk export (a ZIP with an activities.csv manifest) or one FIT or GPX activity
		file. The import runs on this device; nothing is uploaded.
	</p>
	<label>
		Strava export or activity file
		<input type="file" accept=".zip,.fit,.fit.gz,.gpx" disabled={busy} onchange={pick} />
	</label>
	{#if busy}<p aria-live="polite">{progress || 'Importing...'}</p>{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if summary}
		<h3>Import summary</h3>
		<p>{summaryLine}{summary.failed ? ': see the reasons below' : ''}</p>
		{#if summary.reasons.length}
			<ul>
				{#each summary.reasons as entry, index (index)}
					<li>{entry.filename ?? 'An activity'} — {entry.reason}</li>
				{/each}
			</ul>
		{/if}
		{#if summary.imported}
			<a href={resolve('/progress')}>View imported activities</a>
		{:else}
			<p>No new activities were stored.</p>
		{/if}
	{/if}
</section>
