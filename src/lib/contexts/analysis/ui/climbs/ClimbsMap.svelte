<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ClimbSummaryDto } from '../../application/dto';
	import { categoryColor, metres, percent } from './palette';
	import { markerDot, tooltipText } from './map-nodes';
	import 'leaflet/dist/leaflet.css';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * Overview Leaflet map: lazy, category-colored 48 px marker targets for capped
	 * climb points. It sends tile traffic only for the opt-in OSM setting and keeps
	 * markers useful on the blank offline grid when every tile is unavailable.
	 */
	let {
		climbs,
		tiles = null,
		label = 'Map of the detected climbs'
	}: { climbs: ClimbSummaryDto[]; tiles?: TileLayerDto | null; label?: string } = $props();

	let container: HTMLDivElement;
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let markers: import('leaflet').Marker[] = [];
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

	/** Redraw capped marker targets whenever the filtered overview changes. */
	$effect(() => {
		if (!map || !leaflet) return;
		markers.forEach((marker) => marker.remove());
		markers = [];
		const bounds: [number, number][] = [];
		for (const climb of climbs.slice(0, 200)) {
			if (climb.lat == null || climb.lng == null) continue;
			const color = categoryColor(climb.category);
			const marker = leaflet
				.marker([climb.lat, climb.lng], {
					icon: leaflet.divIcon({
						className: 'tmw-climb-marker',
						html: markerDot(color),
						iconSize: [48, 48],
						iconAnchor: [24, 24]
					}),
					keyboard: true,
					title: `${climb.name}, ${climb.category ?? 'Uncategorized'}`
				})
				.bindTooltip(
					tooltipText(
						`${climb.name} · ${climb.category ?? 'Uncategorized'} · ${metres(climb.distanceM)} · ${percent(climb.avgGrade)}`
					)
				)
				.on('click', () => void goto(resolve('/climbs/[id]', { id: climb.id })))
				.addTo(map);
			markers.push(marker);
			bounds.push([climb.lat, climb.lng]);
		}
		if (bounds.length) map.fitBounds(leaflet.latLngBounds(bounds), { padding: [18, 18] });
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
	:global(.tmw-climb-marker) {
		border: 0;
		background: transparent;
	}
	:global(.tmw-climb-marker span) {
		display: block;
		width: 24px;
		height: 24px;
		margin: 12px;
		border: 3px solid var(--color-surface);
		border-radius: 50%;
		box-shadow: 0 1px 4px var(--color-shadow);
	}
</style>
