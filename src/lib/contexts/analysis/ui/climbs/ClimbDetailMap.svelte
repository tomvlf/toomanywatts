<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { cssColors } from '$lib/ui/css-color';
	import { append } from '$lib/shared-kernel/arrays';
	import { categoryColor } from './palette';
	import type { ClimbDetailDto } from '../../application/dto';
	import 'leaflet/dist/leaflet.css';

	/**
	 * One climb polyline highlighted over the surrounding saved track context. Leaflet
	 * loads lazily; opt-in OSM tiles share the app's policy while the offline grid keeps
	 * all local geometry visible without any tile success assumption.
	 */
	let {
		detail,
		tiles = null
	}: { detail: ClimbDetailDto; tiles?: TileLayerDto | null } = $props();

	let container: HTMLDivElement;
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let contextLines: import('leaflet').Polyline[] = [];
	let climbLine: import('leaflet').Polyline | undefined;
	let tileLayer: import('leaflet').TileLayer | undefined;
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

	/** Redraw surrounding tracks and the selected climb line without main-thread point processing. */
	$effect(() => {
		if (!map || !leaflet) return;
		contextLines.forEach((line) => line.remove());
		contextLines = [];
		climbLine?.remove();
		const bounds: [number, number][] = [];
		const { context } = cssColors(document.documentElement, { context: '--color-control-border-soft' });
		for (const track of detail.surroundingTracks) {
			const path = track.polyline.map((point) => [point.lat, point.lng] as [number, number]);
			if (!path.length) continue;
			contextLines.push(
				leaflet.polyline(path, {
					className: 'tmw-climb-context',
					color: context,
					weight: 3,
					opacity: 0.75
				}).addTo(map)
			);
			append(bounds, path);
		}
		const climbPath = detail.climb.polyline.map((point) => [point.lat, point.lng] as [number, number]);
		if (climbPath.length) {
			climbLine = leaflet
				.polyline(climbPath, {
					className: 'tmw-climb-detail-line',
					color: categoryColor(detail.climb.category),
					weight: 6,
					opacity: 1
				})
				.addTo(map);
			append(bounds, climbPath);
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

<section aria-labelledby="climb-map-heading">
	<h2 id="climb-map-heading">Climb in track context</h2>
	<div class="frame">
		<div class="map" bind:this={container} role="img" aria-label="Map of the climb and surrounding tracks"></div>
		<p class="attribution" hidden={!tiles}>
			<a href={tiles?.attributionUrl} target="_blank" rel="external noopener noreferrer">
				{tiles?.attribution}
			</a><span role="status">
				{tilesFailed ? ' · Tiles unavailable, showing the offline grid' : ''}
			</span>
		</p>
	</div>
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
	.attribution a {
		color: inherit;
	}
</style>
