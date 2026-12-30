<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows how many activities still have to be calculated, and lets the reader try failed ones again.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { bus } from '$lib/composition';
	import type { Result } from '$lib/shared-kernel/types';
	import type { AnalysisStatus } from '../application/dto';

	let {
		status,
		retry
	}: {
		/** Reads how far the work is. */
		status: () => Promise<Result<AnalysisStatus>>;
		/** Starts the failed ones again. */
		retry: () => Promise<Result<number>>;
	} = $props();

	/** How far the work is; null while it is read. */
	let current = $state.raw<AnalysisStatus | null>(null);
	/** How many are left; null while unknown. */
	let remaining = $state<number | null>(null);
	/** What went wrong while reading, in words. */
	let loadError = $state('');
	/** True while the work is started again; the button is then off. */
	let retrying = $state(false);
	/** What went wrong while starting again, in words. */
	let retryError = $state('');

	/** Reads how far the work is. */
	async function load() {
		const result = await status();
		if (result.ok) {
			current = result.value;
			remaining = result.value.pending;
			loadError = '';
		} else loadError = `Couldn’t read the analysis status. ${result.error}`;
	}

	/** Starts the failed ones again. */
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
		return () => {
			progress();
			drained();
		};
	});
</script>

<section aria-labelledby="analysis-heading">
	<h2 id="analysis-heading">Analysis</h2>
	{#if loadError}
		<p role="alert">{loadError}</p>
	{:else if current === null}
		<p role="status">Loading…</p>
	{:else}
		<p role="status" aria-live="polite">
			{#if remaining}
				{remaining} left
			{:else if current.failed.length}
				Done, with failures
			{:else}
				Done
			{/if}
		</p>
		{#if current.failed.length}
			<h3>Failed: {current.failed.length}</h3>
			<ul>
				{#each current.failed as failure (`${failure.kind}:${failure.targetId}`)}
					<li>
						{failure.kind === 'terrain'
							? 'GPS track'
							: failure.kind === 'named'
								? 'Named climbs'
								: 'Activity'}
						<code>{failure.targetId}</code>: {failure.lastError ?? '--'}
					</li>
				{/each}
			</ul>
			<button type="button" disabled={retrying} onclick={tryAgain}>
				{retrying ? 'Restarting…' : 'Retry'}
			</button>
			{#if retryError}<p role="alert">{retryError}</p>{/if}
		{/if}
	{/if}
</section>

<style>
	h3 {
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
