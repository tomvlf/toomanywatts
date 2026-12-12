<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import type { LatLng } from '$lib/shared-kernel/value-objects';
	import type { CircleMarker, Map as LeafletMap, Polyline } from 'leaflet';

	/**
	 * Offline map pane: Leaflet renders the recorded path, a planned route and the live
	 * position on a blank basemap. No tile layer is ever added, so nothing leaves the
	 * device and the map works with no network at all.
	 */
	let {
		path = [],
		route = [],
		position = null,
		label = 'Map'
	}: {
		/** The recorded or imported line, solid. */
		path?: LatLng[];
		/** A planned route overlay, dashed. */
		route?: LatLng[];
		/** The live position dot. */
		position?: LatLng | null;
		label?: string;
	} = $props();

	let container: HTMLDivElement;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<LeafletMap | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let trackLine: Polyline | undefined;
	let routeLine: Polyline | undefined;
	let dot: CircleMarker | undefined;
	let fitted = false;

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
		if (!container.isConnected) return;
		map = leaflet.map(container, { attributionControl: false, zoomControl: true });
	});
</script>

<div class="map" role="img" aria-label={label} bind:this={container}></div>

<style>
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
		stroke: white;
		fill: var(--action);
	}
</style>
