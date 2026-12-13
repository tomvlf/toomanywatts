<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { HeatCell } from '../../application/dto';

	/**
	 * Canvas-drawn heat cells of the saved tracks: no tile layer is ever added, so the
	 * map works fully offline and nothing leaves the device. Leaflet and the heat
	 * layer load as one lazy chunk with this page.
	 */
	let { cells, label = 'GPS sample density heatmap' }: { cells: readonly HeatCell[]; label?: string } =
		$props();

	/** Cells are already aggregated; this caps only what the canvas draws. */
	const DRAWN_CELLS = 4_000;

	let container: HTMLDivElement;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let layer: import('leaflet').Layer | undefined;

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

<div class="map" bind:this={container} role="img" aria-label={label}></div>

<style>
	.map {
		height: min(70vh, 26rem);
		border-radius: 0.5rem;
		border: 1px solid #d6e0eb;
		/* The blank offline basemap: a calm grid instead of external tiles. */
		background:
			linear-gradient(#d6e0eb 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, #d6e0eb 1px, transparent 1px) 0 0 / 2rem 2rem,
			#f4f7fa;
	}
</style>
