<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Imports activities from a file the athlete picks. Everything is read on the device itself.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { bus } from '$lib/composition';
	import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import { progressView, type PhaseProgress } from './import-progress';

	/** What the page gives this component. */
	let {
		importActivities
	}: {
		/** Bound import use case; the page owns composition and the outdoor app. */
		importActivities: (source: ImportSource) => Promise<Result<ImportSummary>>;
	} = $props();

	/** True while an import runs. */
	let busy = $state(false);
	/** Latest shown progress of the running phase; null while unpacking or reading the file. */
	let progress = $state<PhaseProgress | null>(null);
	/** When the numbers on screen were last refreshed, in Unix milliseconds. */
	let shownAt = $state(0);
	/** How many steps this import has: reading and saving, or saving only. */
	let steps = $state<1 | 2>(1);
	/** The result; null until the import is done. */
	let summary = $state<ImportSummary | null>(null);
	/** What went wrong, in words; empty when nothing did. */
	let error = $state('');

	/** Pick a Strava bulk export or one activity file; the chosen upload stays local. */
	async function pick(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		input.value = '';
		error = '';
		summary = null;
		progress = null;
		const zip = file.name.toLowerCase().endsWith('.zip');
		// The codec limit, checked before reading the file into memory; an archive is read in parts.
		if (!zip && file.size > 268_435_456) {
			error = 'That file is larger than 256 MiB. Import a smaller one.';
			return;
		}
		busy = true;
		steps = zip ? 2 : 1;
		const stop = listen();
		try {
			const source: ImportSource = zip
				? { zip: file }
				: { file: { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } };
			const result = await importActivities(source);
			if (result.ok) summary = result.value;
			else error = result.error;
		} catch (cause) {
			error = `Cannot read that file: ${String(cause)}`;
		} finally {
			stop();
			progress = null;
			busy = false;
		}
	}

	/** Redraw at most this often (ms); phase changes and completed phases show at once. */
	const REDRAW_MS = 250;

	/**
	 * Follow both import phases on the bus. Each phase keeps its own start time so the rate
	 * and estimate measure that phase only. Updates are coalesced so a fast import does not
	 * re-render per activity on a low-power phone. Returns the unsubscribe.
	 */
	function listen(): () => void {
		let pending: PhaseProgress | null = null;
		let pendingAt = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let decodeStart: number | null = null;
		let saveStart = 0;
		/** Shows the newest progress now. */
		const flush = () => {
			clearTimeout(timer);
			timer = undefined;
			if (!pending) return;
			progress = pending;
			// Measure at the report, not the redraw, so coalescing never skews the rate.
			shownAt = pendingAt;
			pending = null;
		};
		/** Takes in progress, but redraws only now and then so a slow phone keeps up. */
		const report = (next: PhaseProgress) => {
			pending = next;
			pendingAt = performance.now();
			if (progress?.phase !== next.phase || next.done >= next.total) flush();
			else timer ??= setTimeout(flush, REDRAW_MS);
		};
		const stops = [
			bus.on('ImportDecoding', ({ done, total }) => {
				decodeStart ??= performance.now();
				report({ phase: 'decoding', done, total, startedAt: decodeStart });
			}),
			bus.on('ImportStarted', ({ total }) => {
				saveStart = performance.now();
				report({ phase: 'saving', done: 0, total, startedAt: saveStart });
			}),
			bus.on('ImportProgress', ({ done, total }) =>
				report({ phase: 'saving', done, total, startedAt: saveStart })
			)
		];
		return () => {
			clearTimeout(timer);
			for (const stop of stops) stop();
		};
	}

	/** The progress in words; null while there is nothing to tell. */
	const view = $derived(progress ? progressView(progress, shownAt, steps) : null);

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
	<h2 id="import-heading">Import</h2>
	<label>
		Strava ZIP, FIT or GPX
		<input type="file" accept=".zip,.fit,.fit.gz,.gpx" disabled={busy} onchange={pick} />
	</label>
	{#if busy}
		<div class="import-progress">
			<!-- Announces each step once; the counts below change too often to read aloud. -->
			<p id="import-step" aria-live="polite">
				{view?.label ?? (steps === 2 ? 'Unpacking…' : 'Reading…')}
			</p>
			{#if progress && view}
				<progress
					max={Math.max(1, progress.total)}
					value={progress.done}
					aria-labelledby="import-step"
					aria-valuetext={view.count}
				></progress>
				<p class="import-stats">
					<span>{view.count}</span>
					{#if view.rate}
						<span>{view.rate}</span>
					{:else if progress.done < progress.total}
						<span>…</span>
					{/if}
					{#if view.remaining}<span>{view.remaining}</span>{/if}
				</p>
			{/if}
		</div>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if summary}
		<h3>Summary</h3>
		<p>{summaryLine}</p>
		{#if summary.reasons.length}
			<ul>
				{#each summary.reasons as entry, index (index)}
					<li>{entry.filename ?? '--'} — {entry.reason}</li>
				{/each}
			</ul>
		{/if}
		{#if summary.imported}
			<a href={resolve('/activities')}>View</a>
		{:else}
			<p>Nothing new.</p>
		{/if}
	{/if}
</section>

<style>
	.import-progress {
		max-width: 32rem;
	}
	.import-progress p {
		margin: 0.5rem 0;
	}
	progress {
		display: block;
		width: 100%;
		height: 1rem;
		accent-color: var(--action);
	}
	.import-stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		font-variant-numeric: tabular-nums;
	}
</style>
