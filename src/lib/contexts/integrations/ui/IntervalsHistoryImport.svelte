<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import type { HistoryImport, ImportProgress, ImportStatus } from '../application/dto';
	import ImportProgressBar from './ImportProgressBar.svelte';
	import { messages } from './messages';

	/**
	 * Import past rides and runs from Intervals.icu into this browser. The run is started by
	 * the athlete, shows its progress as it goes, can be stopped and resumes where it stopped.
	 */
	let {
		readStatus,
		importHistory,
		online
	}: {
		/** Asks how far the import got. */
		readStatus: () => Promise<Result<ImportStatus | null>>;
		/** Runs the import. */
		importHistory: (input: {
			/** The first day to import. */
			from: string;
			/** Stops the import when the athlete asks. */
			signal: AbortSignal;
			/** Hears how far it is. */
			onProgress: (progress: ImportProgress) => void;
		}) => Promise<Result<HistoryImport>>;
		/** Whether there is a connection to the internet. */
		online: boolean;
	} = $props();

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

	/** At least two digits. */
	const pad = (n: number) => String(n).padStart(2, '0');
	/** A date as the date field wants it. */
	const dayOf = (date: Date) =>
		`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	/** Today; no later day can be chosen. */
	const today = dayOf(new Date());

	/** The current moment. */
	const now = new Date();
	// The same calendar day one year back; 29 February falls back to 1 March.
	const yearAgo = dayOf(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()));

	/** How far earlier imports got. */
	let status = $state<ImportStatus | null>(null);
	/** The chosen first day. */
	let from = $state(yearAgo);
	/** The way to stop the running import; null when none runs. */
	let running = $state<AbortController | null>(null);
	/** How far the running import is. */
	let progress = $state<ImportProgress | null>(null);
	/** The result of the last run. */
	let outcome = $state<HistoryImport | null>(null);
	/** What went wrong, in words. */
	let error = $state('');

	/** Whether the athlete chose the first day themselves; polling never overwrites that. */
	let chosen = $state(false);

	/** Read again how far the import got. */
	async function refresh() {
		const read = await readStatus();
		if (!read.ok) error = read.error;
		else {
			status = read.value;
			if (status && !chosen) from = status.from;
		}
	}
	$effect(() => {
		void refresh();
		// Follow a background import live: the saved range advances while the app is open,
		// so the panel shows the progress a run makes without the athlete restarting it (D8).
		const timer = setInterval(() => void refresh(), 5_000);
		return () => clearInterval(timer);
	});

	/** Start, or continue, the import from the chosen day. */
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

	/** The result in words. */
	const counts = (run: HistoryImport) =>
		m.import_counts(run.imported, run.duplicates, run.skipped, run.failed);
</script>

<section class="history" aria-labelledby="intervals-history-heading">
	<h3 id="intervals-history-heading">{m.import_history}</h3>
	<p>
		{#if status?.through}
			{formatDate(status.from)} – {formatDate(status.through)}{#if status.through === today}
				· {m.up_to_date}{/if}
		{:else if status}
			{m.from_since(formatDate(status.from))}
		{:else}
			--
		{/if}
	</p>
	{#if status}
		<ImportProgressBar {status} {today} />
	{/if}
	{#if status && status.through !== today}
		<p>{m.import_runs_while_open}</p>
	{/if}
	<div class="controls">
		<label>
			{m.from_label}
			<input
				type="date"
				bind:value={from}
				max={today}
				disabled={running !== null}
				oninput={() => (chosen = true)}
				required
			/>
		</label>
		{#if running}
			<button type="button" onclick={() => running?.abort()}>{m.stop}</button>
		{:else}
			<button type="button" onclick={start} disabled={!online || !from}>
				{status ? m.continue_import : m.import}
			</button>
		{/if}
	</div>
	{#if !online && !running}<p>{m.offline}</p>{/if}
	<p role="status" aria-live="polite">
		{#if running && progress}
			{formatDate(progress.oldest)} – {formatDate(progress.newest)} · {progress.done}/{progress.total}
			·
			{m.imported_count(progress.imported)}
		{:else if running}
			{m.loading}
		{:else if outcome}
			{counts(outcome)}
			{#if outcome.complete}· {m.up_to_date}{:else if outcome.stopped?.why !== 'failure'}{phrase(
					outcome.stopped?.message ?? ''
				)}{/if}
		{/if}
	</p>
	<p role="alert">
		{#if outcome?.stopped?.why === 'failure'}{phrase(
				m.stopped_with(outcome.stopped.message)
			)}{/if}{phrase(error)}
	</p>
	{#if outcome?.reasons.length}
		<details>
			<summary>{m.skipped_count(outcome.reasons.length)}</summary>
			<ul>
				{#each outcome.reasons as reason, index (index)}<li>{phrase(reason)}</li>{/each}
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
