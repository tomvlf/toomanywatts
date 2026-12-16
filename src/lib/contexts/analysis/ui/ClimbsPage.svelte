<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { application, bus, outdoor } from '$lib/composition';
	import type { ClimbSummaryDto, StoredClimb } from '../application/dto';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import ClimbsTable from './climbs/ClimbsTable.svelte';
	import ClimbsMap from './climbs/ClimbsMap.svelte';
	import ClimbProfile from './climbs/ClimbProfile.svelte';
	import { readTrackProfile } from '../application/queries/track-profile';
	import {
		activeFilterCount,
		defaultClimbFilters,
		describeClimbFilters,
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
	let storedClimbs = $state<StoredClimb[]>([]);
	let selectedTrackId = $state('');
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
	const selectedTrack = $derived(
		tracks.find((track) => track.id === selectedTrackId) ??
			tracks.find((track) => storedClimbs.some((climb) => climb.trackId === track.id)) ??
			null
	);
	const selectedStoredClimbs = $derived(
		selectedTrack
			? storedClimbs.filter((climb) => climb.trackId === selectedTrack.id)
			: []
	);
	const overviewProfile = $derived(
		selectedTrack ? readTrackProfile(selectedTrack, selectedStoredClimbs) : null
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
			const raw = await app.readClimbs();
			storedClimbs = raw.ok ? [...raw.value] : [];
			const withClimbs = saved.find((track) =>
				storedClimbs.some((climb) => climb.trackId === track.id)
			);
			selectedTrackId = withClimbs?.id ?? saved[0]?.id ?? '';
			await refresh(app);
		} catch (cause) {
			error = `Cannot load climbs: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** Refresh the local list and map without main-thread climbing or terrain computation. */
	async function refresh(app: Awaited<ReturnType<typeof application>>) {
		const filter = toClimbFilter(filters);
		const [listed, mapped] = await Promise.all([
			app.getClimbs(filter, { key: 'distance', direction: 'desc' }),
			app.getClimbMapPoints()
		]);
		if (!listed.ok) throw Error(listed.error);
		if (!mapped.ok) throw Error(mapped.error);
		climbs = [...listed.value];
		const visibleIds = new Set(climbs.map((climb) => climb.id));
		mapPoints = mapped.value.points.filter((point) => visibleIds.has(point.id));
		mapCapped = mapped.value.capped;
	}

	$effect(() => {
		void filters;
		let active = true;
		void (async () => {
			try {
				const app = await application();
				if (active) await refresh(app);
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
<p>Detected locally from saved rides. Data stays on this device.</p>
<nav aria-label="Climb views">
	<a href={resolve('/named-climbs')}>Named climbs</a>
</nav>
<div class="toolbar">
	<p class="summary">{describeClimbFilters(filters)} · {climbs.length} matching</p>
	<div class="toolbar-actions">
		{#if tracks.length > 1}
			<label class="track-picker">
				<span>Track</span>
				<select bind:value={selectedTrackId}>
					{#each tracks as track (track.id)}
						<option value={track.id}>{new Date(track.startedAt).toLocaleDateString()}</option>
					{/each}
				</select>
			</label>
		{/if}
		<button type="button" class="customize" aria-haspopup="dialog" onclick={() => drawer?.showModal()}>
			Customize{active ? ` (${active})` : ''}
		</button>
	</div>
</div>

{#if active}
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
		{#if filters.minDistance}
			<li>
				<button type="button" onclick={() => (filters.minDistance = '')}>
					Min: {filters.minDistance} km ×
				</button>
			</li>
		{/if}
		{#if filters.maxDistance}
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
{/if}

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

		<section class="climb-hero" aria-label="Climb map and elevation profile">
			<div class="hero-map">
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
			</div>
			<div class="hero-profile">
				<h2>Elevation profile</h2>
				{#if overviewProfile && overviewProfile.runs.length}
					<ClimbProfile
						profile={overviewProfile}
						label="Elevation profile of the selected track"
					/>
				{:else}
					<p role="note">No measured altitude to draw a profile from.</p>
				{/if}
			</div>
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
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		margin: 1rem 0;
	}
	.summary {
		margin: 0;
	}
	.toolbar-actions {
		display: flex;
		align-items: end;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.track-picker {
		display: grid;
		gap: 0.2rem;
		font-size: 0.85rem;
		font-weight: 700;
	}
	.track-picker select {
		min-width: 10rem;
	}
	button {
		min-height: 48px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		list-style: none;
		margin: 0 0 1rem;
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
	.climb-hero {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: 1.25rem;
		align-items: stretch;
	}
	.hero-map,
	.hero-profile {
		min-width: 0;
	}
	.hero-map :global(.map),
	.hero-profile :global(.canvas) {
		min-height: 22rem;
	}
	.hero-profile :global(.profile) {
		min-height: 22rem;
	}
	section {
		margin-top: 1.5rem;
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
		.climb-hero {
			grid-template-columns: minmax(0, 1fr);
		}
		.hero-map :global(.map),
		.hero-profile :global(.canvas),
		.hero-profile :global(.profile) {
			min-height: 18rem;
		}
	}
	section {
		margin-top: 1.5rem;
	}
</style>
