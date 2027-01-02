<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The map of one climb, with its start and its top.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { categoryColor } from './palette';
	import type { ClimbDetailDto } from '../../application/dto';
	import 'leaflet/dist/leaflet.css';
	import { messages } from '../messages';

	/** The map's words. */
	const m = messages();

	/**
	 * The climb alone, fitted to the view, with its start and top marked. Leaflet loads
	 * lazily; opt-in OSM tiles share the app's policy while the offline grid keeps the
	 * climb visible without any tile success assumption.
	 */
	let { detail, tiles = null }: { detail: ClimbDetailDto; tiles?: TileLayerDto | null } = $props();

	/** The part of the page that holds the map. */
	let container: HTMLDivElement;
	/** The map, once it is loaded. */
	let map = $state<import('leaflet').Map | undefined>();
	/** The program that shows maps, once it is loaded. */
	let leaflet = $state<typeof import('leaflet') | undefined>();
	/** The line and the two marks on the map. */
	let climbLayers: import('leaflet').Layer[] = [];
	/** Goes up when the colors change, so the climb is drawn again. */
	let scheme = $state(0);
	/** The map pictures from the internet, when the athlete allowed them. */
	let tileLayer: import('leaflet').TileLayer | undefined;
	/** Whether those pictures could not be loaded. */
	let tilesFailed = $state(false);

	/** Apply the app-shell tile choice only after Leaflet is loaded; failures stay textual. */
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

	/** Draw the climb line with a hollow start marker and a filled top marker. */
	$effect(() => {
		if (!map || !leaflet) return;
		void scheme;
		climbLayers.forEach((layer) => layer.remove());
		climbLayers = [];
		const climbPath = detail.climb.polyline.map(
			(point) => [point.lat, point.lng] as [number, number]
		);
		const start = climbPath[0];
		const top = climbPath.at(-1);
		if (!start || !top) return;
		const { ink, surface } = cssColors(document.documentElement, {
			ink: '--color-text-strong',
			surface: '--color-bg'
		});
		/** Makes one round mark. */
		const marker = (at: [number, number], className: string, fill: string) =>
			leaflet!.circleMarker(at, {
				className,
				radius: 7,
				color: ink,
				weight: 3,
				fillColor: fill,
				fillOpacity: 1,
				interactive: false
			});
		climbLayers = [
			leaflet.polyline(climbPath, {
				className: 'tmw-climb-detail-line',
				color: categoryColor(detail.climb.category),
				weight: 6,
				opacity: 1,
				interactive: false
			}),
			marker(start, 'tmw-climb-start', surface),
			marker(top, 'tmw-climb-top', ink)
		];
		climbLayers.forEach((layer) => layer.addTo(map!));
		map.fitBounds(leaflet.latLngBounds(climbPath), { padding: [24, 24] });
	});

	onMount(() => {
		void (async () => {
			leaflet = await import('leaflet');
			if (!container.isConnected) return;
			map = leaflet.map(container, { attributionControl: false, zoomControl: false });
			leaflet.control.zoom({ zoomInTitle: m.zoom_in, zoomOutTitle: m.zoom_out }).addTo(map);
		})();
		const stopWatching = onColorSchemeChange(() => (scheme += 1));
		return () => {
			stopWatching();
			map?.remove();
		};
	});
</script>

<section aria-labelledby="climb-map-heading">
	<h2 id="climb-map-heading">{m.map}</h2>
	<div class="frame">
		<div class="map" bind:this={container} role="group" aria-label={m.map_of_climb}></div>
		<p class="attribution" hidden={!tiles}>
			<a href={tiles?.attributionUrl} target="_blank" rel="external noopener noreferrer">
				{tiles?.attribution}
			</a><span role="status">
				{tilesFailed ? m.tiles_unavailable_offline : ''}
			</span>
		</p>
	</div>
	<p class="legend">{m.map_legend}</p>
</section>

<style>
	section {
		margin-top: 1.5rem;
	}
	.frame {
		position: relative;
	}
	.map {
		height: min(60vh, 22rem);
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		background:
			linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			var(--color-bg);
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
		font-size: 1rem;
	}
	.legend {
		margin: 0.25rem 0 0;
		color: var(--color-muted);
	}
	.attribution a {
		color: inherit;
	}
</style>
