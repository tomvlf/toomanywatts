<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import { application, bus } from '$lib/composition';
	import type { NamedClimbSummaryDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';

	// Render a page at a time: thousands of rows at once is slow on low-power phones.
	const PAGE = 30;
	let shown = $state(PAGE);
	let filter = $state('');
	let result = $state<Result<readonly NamedClimbSummaryDto[]> | null>(null);

	async function load() {
		try {
			const app = await application();
			result = await app.getNamedClimbs();
		} catch (cause) {
			result = { ok: false, error: `Cannot open the named-climb catalog: ${String(cause)}` };
		}
	}

	$effect(() => {
		void load();
	});

	$effect(() =>
		bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		})
	);

	// A new filter starts again from the first page.
	$effect(() => {
		void filter;
		shown = PAGE;
	});

	const filtered = $derived(
		(result?.ok ? result.value : []).filter((climb) => {
			const query = filter.trim().toLowerCase();
			if (!query) return true;
			return (
				climb.name.toLowerCase().includes(query) ||
				(climb.variant ?? '').toLowerCase().includes(query)
			);
		})
	);

	function clock(ms: number | null) {
		if (ms == null) return '--';
		const seconds = Math.round(ms / 1000);
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
	}
</script>

<div class="named-climbs-page">
	<BackButton href={resolve('/climbs')} />
	<h1 class="visually-hidden">Named climbs</h1>
	{#if result === null}
		<p role="status">Loading…</p>
	{:else if !result.ok}
		<p role="alert">{result.error}</p>
		{#if result.error.toLowerCase().includes('offline') || result.error
				.toLowerCase()
				.includes('unavailable')}
			<p role="status">Offline · catalog not downloaded yet</p>
		{/if}
	{:else}
		<form class="filters" onsubmit={(event) => event.preventDefault()}>
			<label>
				Filter by name
				<input type="search" bind:value={filter} />
			</label>
		</form>
		<p class="count" aria-live="polite">
			{filtered.length}
			{filtered.length === 1 ? 'climb matches' : 'climbs match'}
		</p>
		<ul>
			{#each filtered.slice(0, shown) as climb (climb.id)}
				<li>
					<a href={resolve('/named-climbs/[id]', { id: climb.id })}>
						<strong>{climb.name}</strong>
						{#if climb.own}<span>Named by you</span>{:else if climb.variant}<span>
								{climb.variant}
							</span>{/if}
					</a>
					<dl>
						<div>
							<dt>Ridden</dt>
							<dd>{climb.timesRidden}</dd>
						</div>
						<div>
							<dt>Best</dt>
							<dd>{clock(climb.bestTimeMs)}</dd>
						</div>
						<div>
							<dt>{climb.own ? 'Distance' : 'Published distance'}</dt>
							<dd>{(climb.lengthM / 1000).toFixed(1)} km</dd>
						</div>
					</dl>
					{#if climb.timesRidden === 0}<p role="status">Not ridden yet</p>{/if}
				</li>
			{:else}
				<li class="empty">No named climbs match.</li>
			{/each}
		</ul>
		{#if filtered.length > shown}
			<button type="button" onclick={() => (shown += PAGE)}>Show more</button>
		{/if}
		<p class="attribution">Climb data © OpenStreetMap contributors (ODbL); CycleTrip, CC BY 4.0.</p>
	{/if}
</div>

<style>
	.filters {
		margin: 1rem 0 0;
	}
	.filters label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
		max-width: 24rem;
	}
	.filters input {
		width: 100%;
	}
	.count {
		color: var(--color-muted);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.75rem;
	}
	li {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.45rem;
		padding: 0.5rem 1rem 0.75rem;
		min-width: 0;
	}
	li a {
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
	}
	li a span {
		color: var(--color-muted);
		font-weight: 400;
		font-size: 0.9rem;
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		margin: 0.25rem 0 0;
	}
	dl div {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.85rem;
	}
	dd {
		margin: 0;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
	li p[role='status'] {
		color: var(--color-muted);
		font-size: 0.9rem;
		margin: 0.25rem 0 0;
	}
	li.empty {
		color: var(--color-muted);
	}
	button {
		margin-top: 1rem;
	}
	.attribution {
		color: var(--color-muted);
		font-size: 0.85rem;
		margin-top: 1.5rem;
	}
</style>
