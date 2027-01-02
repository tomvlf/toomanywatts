<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A small map with a recorded path, a planned route and the rider's position. Street maps load only
when the athlete allowed that in Settings.
-->
<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onDestroy, onMount } from 'svelte';
	import type { LatLng } from '$lib/shared-kernel/value-objects';
	import type { CircleMarker, Map as LeafletMap, Polyline, TileLayer } from 'leaflet';
	import type { TileLayerDto } from '../application/dto';
	import { messages } from './messages';

	/**
	 * Map pane: Leaflet renders the recorded path, a planned route and the live position.
	 * The default basemap is the offline grid, which sends nothing. Tiles are drawn only
	 * when the athlete opted in under Settings and the page passes them in.
	 */
	let {
		path = [],
		route = [],
		position = null,
		tiles = null,
		label
	}: {
		/** The recorded or imported line, solid. */
		path?: LatLng[];
		/** A planned route overlay, dashed. */
		route?: LatLng[];
		/** The live position dot. */
		position?: LatLng | null;
		/** Opt-in tile layer; null keeps the offline grid. */
		tiles?: TileLayerDto | null;
		/** What the map shows, for a screen reader. */
		label?: string;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	// Svelte resets the binding to null when the pane unmounts before Leaflet has loaded.
	let container: HTMLDivElement | null = null;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<LeafletMap | undefined>();
	/** The map library, loaded only when a map is shown. */
	let leaflet = $state<typeof import('leaflet') | undefined>();
	/** The drawn line of the recorded path. */
	let trackLine: Polyline | undefined;
	/** The drawn line of the planned route. */
	let routeLine: Polyline | undefined;
	/** The drawn dot of the current position. */
	let dot: CircleMarker | undefined;
	/** The drawn map pictures. */
	let tileLayer: TileLayer | undefined;
	/** Offline or blocked tiles: say so instead of silently showing the grid. */
	let tilesFailed = $state(false);
	/** Whether the map has already been moved to show the whole path. */
	let fitted = false;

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

	/** Redraw the overlays whenever the page hands over new arrays. */
	$effect(() => {
		if (!map) return;
		trackLine?.remove();
		routeLine?.remove();
		dot?.remove();
		if (route.length) {
			routeLine = leaflet!
				.polyline(
					route.map((point) => [point.lat, point.lng]),
					{ className: 'tmw-route-line', weight: 3, fill: false }
				)
				.addTo(map);
		}
		if (path.length) {
			trackLine = leaflet!
				.polyline(
					path.map((point) => [point.lat, point.lng]),
					{ className: 'tmw-track-line', weight: 4, fill: false }
				)
				.addTo(map);
		}
		if (position) {
			dot = leaflet!
				.circleMarker([position.lat, position.lng], {
					className: 'tmw-position-dot',
					radius: 6
				})
				.addTo(map);
		}
		// Fit the first real frame only; later live fixes must not yank the viewport.
		if (!fitted && (path.length || route.length)) {
			fitted = true;
			const bounds = leaflet!.latLngBounds(
				[...(path.length ? path : route)].map((point) => [point.lat, point.lng])
			);
			map.fitBounds(bounds, { padding: [12, 12] });
		}
	});

	onMount(async () => {
		// Leaflet is a lazy chunk: the first-load budget stays untouched until a map is shown.
		leaflet = await import('leaflet');
		if (!container?.isConnected) return;
		map = leaflet.map(container, { attributionControl: false, zoomControl: false });
		leaflet.control.zoom({ zoomInTitle: m.zoom_in, zoomOutTitle: m.zoom_out }).addTo(map);
	});

	onDestroy(() => {
		// Leaflet binds a window resize listener until remove(); without it every mount
		// leaks its map, tile layer and overlays for the life of the page.
		map?.remove();
		map = undefined;
		tileLayer = undefined;
		trackLine = undefined;
		routeLine = undefined;
		dot = undefined;
	});
</script>

<div class="frame">
	<div class="map" role="img" aria-label={label ?? m.map_label} bind:this={container}></div>
	<!-- Always rendered and hidden without tiles: cheaper than an if-block in three maps. -->
	<p class="attribution" hidden={!tiles}>
		<a href={tiles?.attributionUrl} target="_blank" rel="external noopener noreferrer">
			{tiles?.attribution}
		</a><span role="status">
			{tilesFailed ? ` · ${m.map_tiles_unavailable}` : ''}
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
		/* Also on the ride screen, where text stays at least 16 px (DESIGN.md rule 4). */
		font-size: 1rem;
		line-height: 1.5;
	}
	.attribution a {
		color: inherit;
	}
	.map {
		height: min(60vh, 22rem);
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
		/* The blank offline basemap: a calm grid instead of external tiles. */
		background:
			linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			var(--color-bg);
	}
	/* Leaflet builds its own DOM, so theme the overlays globally through these hooks. */
	:global(.tmw-track-line) {
		stroke: var(--action);
	}
	:global(.tmw-route-line) {
		stroke: var(--action);
		opacity: 0.7;
		stroke-dasharray: 6 6;
	}
	:global(.tmw-position-dot) {
		stroke: var(--color-surface);
		fill: var(--action);
	}
</style>
