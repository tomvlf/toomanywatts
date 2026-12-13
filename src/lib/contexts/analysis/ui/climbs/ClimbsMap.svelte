<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { StoredClimb } from '../../application/dto';
	import { categoryColor, metres, percent } from './palette';
	import 'leaflet/dist/leaflet.css';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * Map of the detected climbs: one polyline per climb, coloured by its Strava-style
	 * category, over the offline grid that sends nothing. Tiles are added only when the
	 * athlete opted in under Settings. Leaflet loads as a lazy chunk.
	 */
	let {
		climbs,
		tiles = null,
		label = 'Map of the detected climbs'
	}: { climbs: StoredClimb[]; tiles?: TileLayerDto | null; label?: string } = $props();

	let container: HTMLDivElement;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let lines: import('leaflet').Polyline[] = [];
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

	/** Net rise of a climb: cumulative up minus cumulative down telescopes to it. */
	const rise = (climb: StoredClimb) => climb.gain - climb.loss;

	// Redraw the climbs whenever the page hands over a new selection.
	$effect(() => {
		if (!map || !leaflet) return;
		lines.forEach((line) => line.remove());
		lines = [];
		const bounds: [number, number][] = [];
		for (const climb of climbs) {
			const path = climb.polyline.map((point) => [point.lat, point.lng] as [number, number]);
			if (!path.length) continue;
			/** Per-climb class hooks let the e2e flow find the lines by category. */
			lines.push(
				leaflet
					.polyline(path, {
						color: categoryColor(climb.category),
						weight: 4,
						className: `tmw-climb-line tmw-climb-${(climb.category ?? 'none').replaceAll(' ', '').toLowerCase()}`
					})
					.bindTooltip(
						`${climb.category ?? 'Uncategorized'} · ${metres(rise(climb))} · ${percent(climb.avgGrade)}`
					)
					.addTo(map!)
			);
			bounds.push(...path);
		}
		if (bounds.length) map.fitBounds(leaflet.latLngBounds(bounds), { padding: [12, 12] });
	});

	onMount(() => {
		void (async () => {
			leaflet = await import('leaflet');
			if (!container.isConnected) return;
			map = leaflet.map(container, { attributionControl: false, zoomControl: true });
		})();
		return () => map?.remove();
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
		background: rgb(255 255 255 / 0.9);
		color: #1f2937;
		font-size: 0.75rem;
		line-height: 1.5;
	}
	.attribution a {
		color: inherit;
	}
	.map {
		height: min(60vh, 22rem);
		border-radius: 0.5rem;
		border: 1px solid #d6e0eb;
		/* The blank offline basemap: a calm grid instead of external tiles. */
		background:
			linear-gradient(#d6e0eb 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, #d6e0eb 1px, transparent 1px) 0 0 / 2rem 2rem,
			#f4f7fa;
	}
</style>
