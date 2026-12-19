<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { routeLinesLayer } from './route-lines-layer';
	import { type HeatColours, type HeatmapTileRenderer, type Rgb } from '../../application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';

	/**
	 * The route heatmap: every ride as a thin line, stronger where more rides share a road,
	 * drawn tile by tile in a worker. This component only places the finished pixels. The
	 * basemap is the offline grid unless the athlete opted in to tiles under Settings.
	 */
	let {
		open,
		bounds,
		tiles = null,
		label = 'Route heatmap'
	}: {
		/** Start the tile worker with the scheme's colours; the page owns the index. */
		open: (colours: HeatColours) => HeatmapTileRenderer | null;
		bounds: Readonly<{ south: number; west: number; north: number; east: number }>;
		tiles?: TileLayerDto | null;
		label?: string;
	} = $props();

	let container: HTMLDivElement;
	let map = $state<import('leaflet').Map | undefined>();
	let leaflet = $state<typeof import('leaflet') | undefined>();
	let tileLayer: import('leaflet').TileLayer | undefined;
	let tilesFailed = $state(false);

	/** Canvas normalises any CSS colour to a six-digit hex, which reads back as numbers. */
	function channels(color: string): Rgb {
		const probe = document.createElement('canvas').getContext('2d');
		if (!probe) return [0, 0, 0];
		probe.fillStyle = color;
		const hex = String(probe.fillStyle);
		const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16) || 0;
		return [channel(1), channel(3), channel(5)];
	}

	function colours(): HeatColours {
		const read = cssColors(container, {
			low: '--color-route-heat-low',
			high: '--color-route-heat-high'
		});
		return { low: channels(read.low), high: channels(read.high) };
	}

	/** Swap the basemap under the lines; offline, failed tiles leave the grid visible. */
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
		tileLayer?.bringToBack();
	});

	onMount(() => {
		let renderer: HeatmapTileRenderer | null = null;
		let stopScheme = () => {};
		let lines: import('leaflet').GridLayer | undefined;
		void (async () => {
			const kit = await import('leaflet');
			// The map may unmount (a sport switch) before Leaflet loads; the binding is then null.
			if (!container?.isConnected) return;
			leaflet = kit;
			const view = kit.map(container, {
				attributionControl: false,
				zoomControl: true,
				maxZoom: 18
			});
			map = view;
			renderer = open(colours());
			if (!renderer) return;
			const draw = renderer;
			lines = routeLinesLayer(kit, draw);
			lines.addTo(view);
			view.fitBounds(kit.latLngBounds([bounds.south, bounds.west], [bounds.north, bounds.east]), {
				padding: [12, 12],
				maxZoom: 15
			});
			// A new scheme recolours the lines: later tiles use the new colours, and redraw
			// asks for every visible tile again.
			stopScheme = onColorSchemeChange(() => {
				draw.setColours(colours());
				lines?.redraw();
			});
		})();
		return () => {
			stopScheme();
			renderer?.close();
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
<div class="legend" aria-hidden="true">
	<span>Fewer activities</span>
	<span class="ramp"></span>
	<span>More activities</span>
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
		height: min(75vh, 36rem);
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
		/* The blank offline basemap: a calm grid instead of external tiles. */
		background:
			linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 2rem 2rem,
			var(--color-bg);
	}
	.legend {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.5rem;
		font-size: 0.875rem;
		color: var(--color-muted);
	}
	.ramp {
		width: 8rem;
		height: 0.5rem;
		border-radius: 0.25rem;
		background: linear-gradient(
			to right,
			var(--color-route-heat-low),
			var(--color-route-heat-high)
		);
	}
</style>
