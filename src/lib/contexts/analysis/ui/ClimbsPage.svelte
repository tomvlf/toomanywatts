<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { application, bus, outdoor } from '$lib/composition';
	import type { ClimbSummaryDto } from '../application/dto';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import ClimbsTable from './climbs/ClimbsTable.svelte';
	import ClimbsMap from './climbs/ClimbsMap.svelte';
	import {
		activeFilterCount,
		defaultClimbFilters,
		distanceKm,
		toClimbFilter,
		type ClimbFilterState
	} from './climbs/climb-filters';
	import { km, metres } from './climbs/palette';

	/**
	 * Local climbs overview: a concise stats strip, an opt-in OSM map and a sortable result
	 * table. Search, category and distance limits live in one customize drawer; the page
	 * reloads after terrain analysis and never invents altitude or success.
	 */
	let { tiles = null }: { tiles?: TileLayerDto | null } = $props();
	let filters = $state<ClimbFilterState>({ ...defaultClimbFilters });
	let drawer = $state<HTMLDialogElement>();
	let tracks = $state<Track[]>([]);
	let climbs = $state<ClimbSummaryDto[]>([]);
	let mapPoints = $state<ClimbSummaryDto[]>([]);
	let mapCapped = $state(false);
	let error = $state('');
	let status = $state('Loading climbs...');
	let pendingAnalysis = $state(0);

	const active = $derived(activeFilterCount(filters));
	const stats = $derived.by(() => {
		const longest = climbs.length ? Math.max(...climbs.map((climb) => climb.distanceM)) : null;
		const gain = climbs.reduce((sum, climb) => sum + climb.gainM, 0);
		const hardest = climbs
			.map((climb) => climb.category)
			.filter((category): category is Exclude<typeof category, null> => category != null)
			.sort((a, b) =>
				['HC', 'Cat 1', 'Cat 2', 'Cat 3', 'Cat 4'].indexOf(a) -
				['HC', 'Cat 1', 'Cat 2', 'Cat 3', 'Cat 4'].indexOf(b)
			)[0];
		return { longest, gain, hardest: hardest ?? null };
	});
	const hasAltitude = $derived(
		tracks.some((track) =>
			track.segments.some((segment) => segment.points.some((point) => point.elevation != null))
		)
	);

	/** Load saved tracks for honest no-altitude state and run only read projections for list/map. */
	async function load() {
		status = 'Loading climbs...';
		error = '';
		try {
			const app = await application();
			const saved = (await (await outdoor()).listTracks())
				.filter((track) => track.status === 'saved')
				.sort((a, b) => b.startedAt - a.startedAt);
			tracks = saved;
			const queued = await app.analysisStatus();
			pendingAnalysis = queued.ok ? queued.value.pending : 0;
			await refresh(app, toClimbFilter(filters));
		} catch (cause) {
			error = `Cannot load climbs: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** Latest refresh request; an older, slower answer never overwrites a newer filter's list. */
	let refreshes = 0;

	/** Refresh the local list and map without main-thread climbing or terrain computation. */
	async function refresh(
		app: Awaited<ReturnType<typeof application>>,
		filter: ReturnType<typeof toClimbFilter>
	) {
		const request = ++refreshes;
		const [listed, mapped] = await Promise.all([
			app.getClimbs(filter, { key: 'distance', direction: 'desc' }),
			app.getClimbMapPoints()
		]);
		if (!listed.ok) throw Error(listed.error);
		if (!mapped.ok) throw Error(mapped.error);
		if (request !== refreshes) return;
		error = '';
		climbs = [...listed.value];
		const visibleIds = new Set(climbs.map((climb) => climb.id));
		mapPoints = mapped.value.points.filter((point) => visibleIds.has(point.id));
		mapCapped = mapped.value.capped;
	}

	$effect(() => {
		// Read every field now, so editing any one of them reruns this effect.
		const filter = toClimbFilter(filters);
		let active = true;
		void (async () => {
			try {
				const app = await application();
				if (active) await refresh(app, filter);
			} catch (cause) {
				if (active) error = `Cannot load climbs: ${String(cause)}`;
			}
		})();
		return () => {
			active = false;
		};
	});

	onMount(() => {
		void load();
		return bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		});
	});
</script>

<div class="climbs-page">
<h1>Climbs</h1>

{#snippet chipList()}
	<ul class="chips" aria-label="Active climb filters">
		{#if filters.search}
			<li><button type="button" onclick={() => (filters.search = '')}>Name: {filters.search} ×</button></li>
		{/if}
		{#if filters.category !== 'all'}
			<li>
				<button type="button" onclick={() => (filters.category = 'all')}>
					Category: {filters.category} ×
				</button>
			</li>
		{/if}
		{#if distanceKm(filters.minDistance) != null}
			<li>
				<button type="button" onclick={() => (filters.minDistance = '')}>
					Min: {filters.minDistance} km ×
				</button>
			</li>
		{/if}
		{#if distanceKm(filters.maxDistance) != null}
			<li>
				<button type="button" onclick={() => (filters.maxDistance = '')}>
					Max: {filters.maxDistance} km ×
				</button>
			</li>
		{/if}
		{#if filters.named !== 'all'}
			<li>
				<button type="button" onclick={() => (filters.named = 'all')}>
					{filters.named === 'yes' ? 'Named' : 'Unnamed'} ×
				</button>
			</li>
		{/if}
	</ul>
{/snippet}

<dialog class="drawer" aria-labelledby="climb-drawer-heading" closedby="any" bind:this={drawer}>
	<form method="dialog" class="filters">
		<h2 id="climb-drawer-heading">Customize list</h2>
		<label>
			Name
			<input type="search" bind:value={filters.search} placeholder="Search climbs" />
		</label>
		<label>
			Category
			<select bind:value={filters.category}>
				<option value="all">Any category</option>
				<option value="HC">HC</option>
				<option value="Cat 1">Cat 1</option>
				<option value="Cat 2">Cat 2</option>
				<option value="Cat 3">Cat 3</option>
				<option value="Cat 4">Cat 4</option>
				<option value="none">Uncategorized</option>
			</select>
		</label>
		<label>
			Minimum distance (km)
			<input type="number" min="0" step="0.1" bind:value={filters.minDistance} />
		</label>
		<label>
			Maximum distance (km)
			<input type="number" min="0" step="0.1" bind:value={filters.maxDistance} />
		</label>
		<label>
			Named catalog
			<select bind:value={filters.named}>
				<option value="all">Any climb</option>
				<option value="yes">Named</option>
				<option value="no">Unnamed</option>
			</select>
		</label>
		<div class="actions">
			{#if active}
				<button type="button" onclick={() => (filters = { ...defaultClimbFilters })}>Clear filters</button>
			{/if}
			<button>Done</button>
		</div>
	</form>
</dialog>

{#if status}<p role="status">{status}</p>{/if}
{#if pendingAnalysis && !status}
	<p role="status">
		Analyzing {pendingAnalysis}
		{pendingAnalysis === 1 ? 'activity' : 'activities'} in the background. Climbs appear when it finishes.
	</p>
{/if}
{#if error}<p role="alert">{error}</p>{/if}

{#if !status}
	{#if tracks.length === 0}
		<p>No saved tracks yet. Record an outdoor ride to see its climbs here.</p>
	{:else}
		<div class="overview">
			<dl class="training-stats" aria-label="Detected climbs overview">
				<div>
					<dt>Climbs</dt>
					<dd>{climbs.length}</dd>
				</div>
				<div>
					<dt>Total gain</dt>
					<dd>{metres(stats.gain)}</dd>
				</div>
				<div>
					<dt>Longest</dt>
					<dd>{stats.longest === null ? '--' : km(stats.longest)}</dd>
				</div>
				<div>
					<dt>Hardest category</dt>
					<dd>{stats.hardest ?? '--'}</dd>
				</div>
			</dl>
			<button type="button" class="customize" aria-haspopup="dialog" onclick={() => drawer?.showModal()}>
				Customize{active ? ` (${active})` : ''}
			</button>
		</div>
		{#if active}{@render chipList()}{/if}

		<section class="climb-map" aria-labelledby="climb-map-heading">
			<h2 id="climb-map-heading">Where the climbs are</h2>
			{#if mapPoints.length}
				<ClimbsMap climbs={mapPoints} {tiles} />
				{#if mapCapped}<p role="status">Map capped at 200 climbs; the table remains complete.</p>{/if}
			{:else if !hasAltitude}
				<p role="note">Saved tracks have no measured altitude. Climbs need track elevation; none is invented.</p>
			{:else}
				<p role="note">
					{active
						? 'No climbs match the active filters.'
						: 'No climbs detected: none rose 30 m over 300 m at 3% or more.'}
				</p>
			{/if}
		</section>

		<section aria-labelledby="climb-table-heading">
			<h2 id="climb-table-heading">Climb results</h2>
			<ClimbsTable climbs={climbs} />
		</section>
		{#if climbs.some((climb) => climb.named)}
			<p class="attribution">Climb data © OpenStreetMap contributors (ODbL)</p>
		{/if}
	{/if}
{/if}
</div>

<style>
	/* Totals and Customize share one ruled row; the button wraps under the totals on narrow screens. */
	.overview {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1rem;
		align-items: center;
		justify-content: space-between;
		border-block: 1px solid var(--color-rule);
		padding: 0.75rem 0;
	}
	.overview .training-stats {
		border: 0;
		padding: 0;
		margin: 0;
	}
	button {
		min-height: 48px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		list-style: none;
		margin: 0.75rem 0 0;
		padding: 0;
	}
	.chips button {
		min-height: 48px;
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		border: 1px solid var(--color-border-strong);
	}
	.drawer {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		margin: auto 0 0;
		padding: 1.25rem;
		border: 0;
		border-radius: 1rem 1rem 0 0;
	}
	.drawer::backdrop {
		background: var(--color-shadow);
	}
	.filters {
		display: grid;
		gap: 1rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	input,
	select {
		min-height: 48px;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		justify-content: end;
	}
	.climb-map :global(.map) {
		min-height: 22rem;
	}
	@media (min-width: 720px) {
		.drawer {
			width: 22rem;
			max-height: none;
			height: 100%;
			margin: 0 0 0 auto;
			border-radius: 1rem 0 0 1rem;
		}
	}
	@media (max-width: 899px) {
		.climb-map :global(.map) {
			min-height: 18rem;
		}
	}
	section {
		margin-top: 1.5rem;
	}
</style>
