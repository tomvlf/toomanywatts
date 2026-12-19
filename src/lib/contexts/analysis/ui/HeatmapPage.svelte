<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { application, bus } from '$lib/composition';
	import HeatmapMap from './heatmap/HeatmapMap.svelte';
	import {
		MAX_HEATMAP_POINTS,
		type HeatColours,
		type HeatmapLines,
		type HeatmapTileRenderer
	} from '../application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * The route heatmap page: every saved track of one sport, or of every sport, as thin
	 * lines, stronger where more of them share a road. The line index is prepared in the background after imports
	 * and saved rides, so this page normally only reads it; tiles draw in a worker. The
	 * sport picker lives in the route; the page receives the selection as a prop.
	 */
	let { sport, tiles = null }: { sport: string; tiles?: TileLayerDto | null } = $props();

	// Raw: the index goes to a worker, and a reactive proxy cannot be copied there.
	let result = $state.raw<HeatmapLines | null>(null);
	let error = $state('');
	let status = $state('');
	/** Bumped per load, so the map remounts with a fresh worker for each index. */
	let shown = $state(0);
	type App = Awaited<ReturnType<typeof application>>;
	let openTiles: App['openHeatmapTiles'] | null = null;

	async function load(read: (app: App) => ReturnType<App['getHeatmapLines']>) {
		error = '';
		try {
			const app = await application();
			openTiles = app.openHeatmapTiles;
			const found = await read(app);
			if (!found.ok) error = found.error;
			else {
				result = found.value;
				shown++;
			}
		} catch (cause) {
			error = `Cannot load the heatmap: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** Start the map's tile worker; the index's buffers move there, so it opens once. */
	function open(colours: HeatColours): HeatmapTileRenderer | null {
		if (!result || !openTiles) return null;
		const opened = openTiles(result.index, colours);
		if (opened.ok) return opened.value;
		error = opened.error;
		return null;
	}

	/** Drop the derived index and build it again; no confirmation needed for derived data. */
	async function rebuild() {
		if (status) return;
		status = 'Rebuilding the heatmap...';
		await load((app) => app.rebuildHeatmapLines(sport));
	}

	// A background refresh finished (an import or a new ride): show the new lines.
	onMount(() =>
		bus.on('HeatmapRefreshed', () => {
			if (!status) void load((app) => app.getHeatmapLines(sport));
		})
	);

	// Reading the sport here makes the effect reload on every switch.
	$effect(() => {
		const chosen = sport;
		status = 'Loading the heatmap...';
		void load((app) => app.getHeatmapLines(chosen));
	});
</script>

<h1>Heatmap</h1>
<div class="training-fields">
	<button type="button" onclick={rebuild} disabled={status !== ''}>Rebuild</button>
</div>
{#if status}<p role="status">{status}</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if result}
	{#if !result.bounds}
		<p>No GPS tracks yet.</p>
	{:else}
		<p>
			{result.index.fixes.toLocaleString()} GPS points from your saved tracks.
			{result.cached ? 'Read from the local cache.' : 'Computed from your saved tracks.'}
		</p>
		{#if result.index.capped}
			<p role="note">
				Some rides are missing: the heatmap stops at {MAX_HEATMAP_POINTS.toLocaleString()} GPS points
				or at its size limit per zoom level.
			</p>
		{/if}
		{#key shown}
			<HeatmapMap
				{open}
				bounds={result.bounds}
				{tiles}
				label="Route heatmap of your saved tracks"
			/>
		{/key}
	{/if}
{/if}
