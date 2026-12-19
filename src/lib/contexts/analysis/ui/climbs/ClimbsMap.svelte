<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ClimbSummaryDto } from '../../application/dto';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { categoryColor, metres, percent } from './palette';
	import { tooltipText } from './map-nodes';
	import 'leaflet/dist/leaflet.css';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * Overview Leaflet map of every filtered climb. All markers share one canvas, so the
	 * cost of a redraw barely grows with the climb count and no marker cap is needed on
	 * low-power phones. The canvas hit tolerance keeps a 48 px pointer target around each
	 * 24 px dot. Canvas markers take no keyboard focus: the table lists every climb, and the
	 * map is the visual overview. It sends tile traffic only for the opt-in OSM setting and
	 * keeps markers visible on the blank offline grid when every tile is unavailable.
	 */
	let {
		climbs,
		tiles = null,
		label = 'Map of the detected climbs; the table below lists every climb'
	}: { climbs: ClimbSummaryDto[]; tiles?: TileLayerDto | null; label?: string } = $props();

	/** Dot radius and stroke in px; radius + stroke / 2 + tolerance reaches 24 px. */
	const RADIUS = 10;
	const STROKE = 3;
	const TOLERANCE = 14;

	let container: HTMLDivElement;
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let markers: import('leaflet').LayerGroup | undefined;
	let drawn = $state(0);
	let scheme = $state(0);
	let tileLayer: import('leaflet').TileLayer | undefined;
	let tilesFailed = $state(false);

	/** Swap the basemap; tile failure leaves the offline grid and marker set visible. */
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
					.on('loading', () => (tilesFailed = false))
					.on('tileerror', () => (tilesFailed = true))
					.addTo(map)
			: undefined;
	});

	/** Redraw every marker on the shared canvas when the filtered climbs or the scheme change. */
	$effect(() => {
		if (!map || !leaflet) return;
		void scheme;
		markers?.remove();
		const { surface } = cssColors(document.documentElement, { surface: '--color-surface' });
		const layers: import('leaflet').CircleMarker[] = [];
		const bounds: [number, number][] = [];
		for (const climb of climbs) {
			if (climb.lat == null || climb.lng == null) continue;
			const text = `${climb.name} · ${climb.category ?? 'Uncategorized'} · ${metres(climb.distanceM)} · ${percent(climb.avgGrade)}`;
			layers.push(
				leaflet
					.circleMarker([climb.lat, climb.lng], {
						radius: RADIUS,
						weight: STROKE,
						color: surface,
						opacity: 1,
						fillColor: categoryColor(climb.category),
						fillOpacity: 1
					})
					// Built on first hover, so thousands of climbs create no tooltip nodes up front.
					.bindTooltip(() => tooltipText(text))
					.on('click', () => void goto(resolve('/climbs/[id]', { id: climb.id })))
			);
			bounds.push([climb.lat, climb.lng]);
		}
		markers = leaflet.layerGroup(layers).addTo(map);
		drawn = layers.length;
		if (bounds.length) map.fitBounds(leaflet.latLngBounds(bounds), { padding: [18, 18] });
	});

	onMount(() => {
		void (async () => {
			leaflet = await import('leaflet');
			if (!container.isConnected) return;
			map = leaflet.map(container, {
				attributionControl: false,
				zoomControl: true,
				// Without a tile layer nothing bounds the zoom, and fitting one climb would
				// zoom until the projection overflows and no marker draws.
				maxZoom: 18,
				renderer: leaflet.canvas({ tolerance: TOLERANCE })
			});
		})();
		const stopWatching = onColorSchemeChange(() => (scheme += 1));
		return () => {
			stopWatching();
			map?.remove();
		};
	});
</script>

<div class="frame">
	<div class="map" bind:this={container} role="img" aria-label={label} data-markers={drawn}></div>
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
		height: min(60vh, 22rem);
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
		background:
			linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			var(--color-bg);
	}
</style>
