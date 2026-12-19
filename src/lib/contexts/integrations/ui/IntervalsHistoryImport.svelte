<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { HistoryImport, ImportProgress, ImportStatus } from '../application/dto';

	/**
	 * Import past rides and runs from Intervals.icu into this browser. The run is started by
	 * the athlete, shows its progress as it goes, can be stopped and resumes where it stopped.
	 */
	let {
		readStatus,
		importHistory,
		online
	}: {
		readStatus: () => Promise<Result<ImportStatus | null>>;
		importHistory: (input: {
			from: string;
			signal: AbortSignal;
			onProgress: (progress: ImportProgress) => void;
		}) => Promise<Result<HistoryImport>>;
		online: boolean;
	} = $props();

	const pad = (n: number) => String(n).padStart(2, '0');
	const dayOf = (date: Date) =>
		`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	const today = dayOf(new Date());

	const now = new Date();
	// The same calendar day one year back; 29 February falls back to 1 March.
	const yearAgo = dayOf(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()));

	let status = $state<ImportStatus | null>(null);
	let from = $state(yearAgo);
	let running = $state<AbortController | null>(null);
	let progress = $state<ImportProgress | null>(null);
	let outcome = $state<HistoryImport | null>(null);
	let error = $state('');

	async function refresh() {
		const read = await readStatus();
		if (!read.ok) error = read.error;
		else {
			status = read.value;
			if (status) from = status.from;
		}
	}
	$effect(() => {
		refresh();
	});

	const formatDay = (day: string) =>
		new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});

	async function start() {
		const controller = new AbortController();
		running = controller;
		error = '';
		outcome = null;
		progress = null;
		const result = await importHistory({
			from,
			signal: controller.signal,
			onProgress: (row) => (progress = row)
		});
		running = null;
		if (result.ok) outcome = result.value;
		else error = result.error;
		await refresh();
	}

	const counts = (run: HistoryImport) =>
		`${run.imported} imported, ${run.duplicates} already here, ${run.skipped} skipped, ${run.failed} failed`;
</script>

<section class="history" aria-labelledby="intervals-history-heading">
	<h3 id="intervals-history-heading">Import history</h3>
	<p>
		{#if status?.through}
			{formatDay(status.from)} – {formatDay(status.through)}
		{:else if status}
			From {formatDay(status.from)}…
		{:else}
			--
		{/if}
	</p>
	<div class="controls">
		<label>
			From
			<input type="date" bind:value={from} max={today} disabled={running !== null} required />
		</label>
		{#if running}
			<button type="button" onclick={() => running?.abort()}>Stop</button>
		{:else}
			<button type="button" onclick={start} disabled={!online || !from}>
				{status ? 'Continue' : 'Import'}
			</button>
		{/if}
	</div>
	{#if !online && !running}<p>Offline</p>{/if}
	<p role="status" aria-live="polite">
		{#if running && progress}
			{formatDay(progress.oldest)} – {formatDay(progress.newest)} · {progress.done}/{progress.total} ·
			{progress.imported} imported
		{:else if running}
			Loading…
		{:else if outcome}
			{counts(outcome)}
			{#if outcome.complete}· Up to date{:else if outcome.stopped?.why !== 'failure'}{outcome
					.stopped?.message}{/if}
		{/if}
	</p>
	<p role="alert">
		{#if outcome?.stopped?.why === 'failure'}Stopped: {outcome.stopped.message}{/if}{error}
	</p>
	{#if outcome?.reasons.length}
		<details>
			<summary>{outcome.reasons.length} skipped</summary>
			<ul>
				{#each outcome.reasons as reason, index (index)}<li>{reason}</li>{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	.history {
		margin-block-start: 1.5rem;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		align-items: end;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	input,
	button {
		min-height: 44px;
		font: inherit;
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
	}
</style>
