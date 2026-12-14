<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { bus } from '$lib/composition';
	import type { Result } from '$lib/shared-kernel/types';
	import type { AnalysisStatus } from '../application/dto';

	let {
		status,
		retry
	}: {
		status: () => Promise<Result<AnalysisStatus>>;
		retry: () => Promise<Result<number>>;
	} = $props();

	let current = $state.raw<AnalysisStatus | null>(null);
	let remaining = $state<number | null>(null);
	let loadError = $state('');
	let retrying = $state(false);
	let retryError = $state('');
	/** What the last automatic FTP estimate changed, in plain words; empty until one ran. */
	let ftpNotice = $state('');

	async function load() {
		const result = await status();
		if (result.ok) {
			current = result.value;
			remaining = result.value.pending;
			loadError = '';
		} else loadError = `Couldn’t read the analysis status. ${result.error}`;
	}

	async function tryAgain() {
		if (retrying) return;
		retrying = true;
		retryError = '';
		const result = await retry();
		retrying = false;
		if (!result.ok) retryError = `Couldn’t restart the analysis. ${result.error}`;
		await load();
	}

	onMount(() => {
		void load();
		// Progress text updates at most once a second, not per job.
		let last = 0;
		const progress = bus.on('AnalysisProgress', (event) => {
			const now = Date.now();
			if (now - last < 1000) return;
			last = now;
			remaining = event.remaining;
		});
		const drained = bus.on('AnalysisQueueDrained', () => void load());
		const estimated = bus.on('FtpEstimated', ({ changed, ftp, raised }) => {
			const current = ftp === null ? 'no current FTP' : `current FTP ${ftp} W`;
			ftpNotice = raised
				? `A ride beat your FTP: ${current} (estimated). See Training thresholds.`
				: `FTP estimated from your rides: ${changed} ${changed === 1 ? 'entry' : 'entries'} updated, ${current}. See Training thresholds.`;
		});
		return () => {
			progress();
			drained();
			estimated();
		};
	});
</script>

<section class="analysis" aria-labelledby="analysis-heading">
	<h2 id="analysis-heading">Activity analysis</h2>
	<p>
		Every saved or imported activity is analyzed once on this device, one at a time, and paused
		while you ride. Pages then read the stored results.
	</p>
	{#if ftpNotice}<p role="status">{ftpNotice}</p>{/if}
	{#if loadError}
		<p role="alert">{loadError}</p>
	{:else if current === null}
		<p role="status">Reading the analysis status...</p>
	{:else}
		<p role="status" aria-live="polite">
			{#if remaining}
				Analyzing in the background: {remaining}
				{remaining === 1 ? 'activity' : 'activities'} left.
			{:else if current.failed.length}
				Analysis finished, except for the activities below.
			{:else}
				All stored activities are analyzed.
			{/if}
		</p>
		{#if current.failed.length}
			<h3>Couldn’t analyze {current.failed.length}</h3>
			<ul>
				{#each current.failed as failure (`${failure.kind}:${failure.targetId}`)}
					<li>
						{failure.kind === 'terrain' ? 'GPS track' : 'Activity'}
						<code>{failure.targetId}</code>: {failure.lastError ?? 'No reason recorded.'}
					</li>
				{/each}
			</ul>
			<button type="button" disabled={retrying} onclick={tryAgain}>
				{retrying ? 'Restarting...' : 'Try again'}
			</button>
			{#if retryError}<p role="alert">{retryError}</p>{/if}
		{/if}
	{/if}
</section>

<style>
	.analysis {
		margin-top: 2rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.analysis h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.analysis h3 {
		font-size: 1.1rem;
	}
	ul {
		max-width: 65ch;
		overflow-wrap: anywhere;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
