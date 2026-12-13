<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { application } from '$lib/composition';
	import HeatmapMap from './heatmap/HeatmapMap.svelte';
	import {
		HEATMAP_RESOLUTIONS,
		MAX_HEATMAP_POINTS,
		type HeatmapCells,
		type HeatmapResolution
	} from '../application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * The heatmap page: every saved track of one sport as worker-computed heat cells
	 * on the offline Leaflet map. Cells are aggregated off the main thread and cached
	 * locally per sport and cell size; a changed track set rebuilds on the next visit.
	 * The sport picker lives in the route; the page receives the selection as a prop.
	 */
	let { sport, tiles = null }: { sport: string; tiles?: TileLayerDto | null } = $props();

	const CELL_SIZES: { value: HeatmapResolution; label: string }[] = [
		{ value: 0.04, label: 'Coarse (about 4 km cells)' },
		{ value: 0.02, label: 'Standard (about 2 km cells)' },
		{ value: 0.01, label: 'Fine (about 1 km cells)' }
	];

	/** Select values are strings; the resolution is looked up from the domain sizes. */
	let cellSize = $state('0.02');
	let result = $state<HeatmapCells | null>(null);
	let error = $state('');
	let status = $state('');

	function resolution(): HeatmapResolution {
		return HEATMAP_RESOLUTIONS.find((size) => String(size) === cellSize) ?? 0.02;
	}

	/** Load the selection; a cache hit skips the worker and says so. */
	async function load(selection: { sport: string; resolution: HeatmapResolution }) {
		status = 'Computing the heatmap...';
		error = '';
		try {
			const app = await application();
			const found = await app.getHeatmap(selection);
			if (!found.ok) error = found.error;
			else result = found.value;
		} catch (cause) {
			error = `Cannot load the heatmap: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** Drop the derived cache and recompute; no confirmation needed for derived data. */
	async function rebuild() {
		if (status) return;
		status = 'Rebuilding the heatmap...';
		error = '';
		try {
			const app = await application();
			const found = await app.rebuildHeatmap({ sport, resolution: resolution() });
			if (!found.ok) error = found.error;
			else result = found.value;
		} catch (cause) {
			error = `Cannot rebuild the heatmap: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	// The selection is built synchronously here, so the effect tracks the sport prop and
	// the cell size, and switching either reloads the cells.
	$effect(() => {
		void load({ sport, resolution: resolution() });
	});
</script>

<h1>Heatmap</h1>
<div class="training-fields">
	<label>
		Cell size
		<select bind:value={cellSize}>
			{#each CELL_SIZES as size (size.value)}
				<option value={String(size.value)}>{size.label}</option>
			{/each}
		</select>
	</label>
	<button type="button" onclick={rebuild} disabled={status !== ''}>Rebuild</button>
</div>
{#if status}<p role="status">{status}</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if result}
	{#if result.cells.length === 0}
		<p>No GPS tracks yet.</p>
	{:else}
		<p>
			{result.totalPoints.toLocaleString()} GPS points in {result.cells.length.toLocaleString()} cells.
			{result.cached ? 'Read from the local cache.' : 'Computed from your saved tracks.'}
		</p>
		{#if result.capped}
			<p role="note">
				Aggregation stopped at the {MAX_HEATMAP_POINTS.toLocaleString()}-fix cap: the map covers only the
				earliest fixes.
			</p>
		{/if}
		<HeatmapMap cells={result.cells} {tiles} label="GPS sample density of your saved tracks" />
	{/if}
{/if}
