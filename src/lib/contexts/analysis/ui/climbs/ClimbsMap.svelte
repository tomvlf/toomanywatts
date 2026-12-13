<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { StoredClimb } from '../../application/dto';
	import { categoryColor, metres, percent } from './palette';
	import 'leaflet/dist/leaflet.css';

	/**
	 * Offline map of the detected climbs: one polyline per climb, coloured by its
	 * Strava-style category. No tile layer is ever added, so nothing leaves the device
	 * and the map works with no network at all. Leaflet loads as a lazy chunk.
	 */
	let { climbs, label = 'Map of the detected climbs' }: { climbs: StoredClimb[]; label?: string } =
		$props();

	let container: HTMLDivElement;
	// Reactive so the redraw effect runs again once the lazy chunk has loaded the map.
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let lines: import('leaflet').Polyline[] = [];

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

<div class="map" bind:this={container} role="img" aria-label={label}></div>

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
</style>
