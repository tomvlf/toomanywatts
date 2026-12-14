<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import type { HeatCell } from '../../application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * Canvas-drawn heat cells of the saved tracks over the offline grid, which sends
	 * nothing. Tiles are added only when the athlete opted in under Settings. Leaflet and
	 * the heat layer load as one lazy chunk with this page.
	 */
	let {
		cells,
		tiles = null,
		label = 'GPS sample density heatmap'
	}: { cells: readonly HeatCell[]; tiles?: TileLayerDto | null; label?: string } = $props();

	/** Cells are already aggregated; this caps only what the canvas draws. */
	const DRAWN_CELLS = 4_000;

	let container: HTMLDivElement;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let layer: import('leaflet').Layer | undefined;
	let tileLayer: import('leaflet').TileLayer | undefined;
	/** Offline or blocked tiles: say so instead of silently showing the grid. */
	let tilesFailed = $state(false);

	/** Swap the basemap under the overlays; offline, failed tiles leave the grid visible. */
	$effect(() => {
		if (!map || !leaflet) return;
		tileLayer?.remove();
		tilesFailed = false;
		tileLayer = tiles
			? leaflet
					.tileLayer(tiles.url, {
						maxZoom: tiles.maxZoom,
						referrerPolicy: tiles.referrerPolicy,
						crossOrigin: tiles.crossOrigin
					})
					// Each pan or zoom starts a new round; any failed tile in it is reported.
					.on('loading', () => (tilesFailed = false))
					.on('tileerror', () => (tilesFailed = true))
					.addTo(map)
			: undefined;
	});

	/**
	 * Inferno-style ramp over the relative cell density: cool, calm and quiet through
	 * bright, never a red alert. The blank basemap is light, so the quiet end stays low.
	 */
	const GRADIENT = {
		0.2: '#000004',
		0.4: '#420a68',
		0.6: '#932667',
		0.8: '#dd513a',
		0.95: '#fca50a',
		1: '#fcffa4'
	};

	/** Busiest cells first; the cap is a display budget, the aggregate keeps every cell. */
	$effect(() => {
		if (!map || !leaflet || !cells.length) return;
		const view = map;
		const kit = leaflet;
		void (async () => {
			if (layer) view.removeLayer(layer);
			const { HeatLayer } = await import('leaflet.heat');
			// The map may have been torn down while the chunk loaded.
			if (!container.isConnected) return;
			const drawn = [...cells].sort((a, b) => b.count - a.count).slice(0, DRAWN_CELLS);
			const max = drawn[0]?.count ?? 1;
			const latlngs = drawn.map((cell) => {
				const lat = (cell.bounds.south + cell.bounds.north) / 2;
				const lng = (cell.bounds.west + cell.bounds.east) / 2;
				return [lat, lng, cell.count / max] as [number, number, number];
			});
			// The plugin's declaration extends a generic Layer that @types/leaflet does not
			// declare, so the instance needs one bridge cast to Leaflet's own layer type.
			const heat = new HeatLayer(latlngs, {
				radius: 20,
				blur: 30,
				minOpacity: 0.15,
				max: 1,
				gradient: GRADIENT
			}) as unknown as import('leaflet').Layer;
			layer = heat;
			view.addLayer(heat);
			// Fit the visited cells, with the same padding the climbs map uses.
			const southWest = drawn.map(
				(cell) => [cell.bounds.south, cell.bounds.west] as [number, number]
			);
			const northEast = drawn.map(
				(cell) => [cell.bounds.north, cell.bounds.east] as [number, number]
			);
			view.fitBounds(kit.latLngBounds([...southWest, ...northEast]), { padding: [12, 12] });
		})();
	});

	onMount(() => {
		void (async () => {
			leaflet = await import('leaflet');
			if (!container.isConnected) return;
			map = leaflet.map(container, { attributionControl: false, zoomControl: true });
		})();
		return () => {
			if (layer && map) map.removeLayer(layer);
			map?.remove();
		};
	});
</script>

<div class="frame">
	<div class="map" bind:this={container} role="img" aria-label={label}></div>
	<!-- Always rendered and hidden without tiles: cheaper than an if-block in three maps. -->
	<p class="attribution" hidden={!tiles}>
		<a href={tiles?.attributionUrl} target="_blank" rel="external noopener noreferrer">
			{tiles?.attribution}
		</a><span role="status">
			{tilesFailed ? ' · Tiles unavailable, showing the offline grid' : ''}
		</span>
	</p>
</div>

<style>
	.frame {
		position: relative;
	}
	/* Leaflet's own control is off; the licence credit sits over the map corner instead. */
	.attribution {
		position: absolute;
		right: 1px;
		bottom: 1px;
		z-index: 1000;
		margin: 0;
		padding: 0.125rem 0.375rem;
		border-radius: 0 0 0.5rem 0;
		background: var(--color-overlay);
		color: var(--color-text-strong);
		font-size: 0.75rem;
		line-height: 1.5;
	}
	.attribution a {
		color: inherit;
	}
	.map {
		height: min(70vh, 26rem);
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
		/* The blank offline basemap: a calm grid instead of external tiles. */
		background:
			linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			var(--color-bg);
	}
</style>
