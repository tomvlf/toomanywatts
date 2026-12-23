<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import type { Land } from '../../application/queries/activity-streams';
	import type { PlaneFrame, RoutePlane } from '../../application/queries/route-spans';
	import type { Pad } from './sheet-chart';
	import type { SheetFocus } from './sheet-focus.svelte';
	import {
		MAP_COLORS,
		drawLand,
		drawRoute,
		drawTiles,
		nearestBucket,
		placeClear,
		routeSwatches,
		toScreen,
		type MapName,
		type RouteColor
	} from './sheet-map';
	import { bucketAt, type SheetSeries } from './sheet-series';
	import { browserTile, tileBox, tileCover, tileStore } from './sheet-tiles';

	/**
	 * The route on contour land made from its own altitudes, or on OpenStreetMap tiles when
	 * the athlete opted in in Settings. Land, route and cursor are separate layers, so sliding
	 * along the route repaints neither of the others. Tiles are requested only for the opt-in
	 * layer; when they cannot load, the land returns and the credit says so.
	 */
	let {
		series,
		plane,
		frame,
		land,
		tiles = null,
		color,
		names,
		focus,
		pad,
		corner,
		label
	}: {
		series: SheetSeries;
		plane: RoutePlane;
		/** Where the plane lies on the Web Mercator world square. */
		frame: PlaneFrame;
		/** Null until the worker made it, and for a track without altitudes. */
		land: Land | null;
		/** The opt-in tile layer, or null for the offline land. */
		tiles: TileLayerDto | null;
		color: RouteColor;
		names: readonly MapName[];
		focus: SheetFocus;
		pad: Pad;
		/** What the controls in the top right corner cover, in pixels. */
		corner: Readonly<{ width: number; height: number }>;
		label: string;
	} = $props();

	let host = $state<HTMLElement>();
	let ground = $state<HTMLCanvasElement>();
	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let height = $state(0);
	/** Raised when the scheme or the typeface changed: canvases do not follow CSS by themselves. */
	let look = $state(0);
	/** Loaded tiles in view, for the data-tiles attribute; and whether any failed. */
	let drawn = $state(0);
	let failed = $state(false);

	const placement = $derived(
		placeClear(
			plane,
			names.map(({ at }) => bucketAt(series, at)),
			width,
			height,
			pad,
			corner
		)
	);
	const swatches = $derived(routeSwatches(series, color));
	const cursor = $derived.by(() => {
		const point = focus.cursor === null ? null : plane[bucketAt(series, focus.cursor)];
		return point ? toScreen(placement, point) : null;
	});

	$effect(() => {
		const restyle = () => look++;
		void document.fonts?.ready.then(restyle);
		return onColorSchemeChange(restyle);
	});

	/** Size a canvas for the screen's density and return its context in CSS pixels. */
	function prepare(target: HTMLCanvasElement) {
		const density = Math.min(2, devicePixelRatio || 1);
		target.width = Math.round(width * density);
		target.height = Math.round(height * density);
		const ctx = target.getContext('2d');
		ctx?.setTransform(density, 0, 0, density, 0, 0);
		return ctx;
	}

	/* Tiles: one store per layer, shown for the current view. */
	let store: ReturnType<typeof tileStore> | null = $state(null);
	$effect(() => {
		if (!tiles) {
			store?.close();
			store = null;
			drawn = 0;
			failed = false;
			return;
		}
		let frameRequest = 0;
		const next = tileStore(tiles.url, browserTile(tiles), () => {
			// Many tiles can settle in a row: redraw at most once per animation frame.
			if (frameRequest) return;
			frameRequest = requestAnimationFrame(() => {
				frameRequest = 0;
				if (!store) return;
				drawn = store.drawable.length;
				failed = store.failed;
				look++;
			});
		});
		store = next;
		return () => {
			if (frameRequest) cancelAnimationFrame(frameRequest);
			next.close();
			if (store === next) store = null;
		};
	});

	/* Show the tiles of the current view: at once for a new store, then 150 ms after the last
	 * change of placement, width or height (the phone sheet changes height while dragging). */
	let shownFor: { store: ReturnType<typeof tileStore>; frame: PlaneFrame } | null = null;
	$effect(() => {
		const current = store;
		if (!current || !tiles || !width || !height) return;
		const show = () => {
			current.show(tileCover(frame, placement, { width, height }, tiles.maxZoom));
			drawn = current.drawable.length;
			failed = current.failed;
		};
		if (!shownFor || shownFor.store !== current || shownFor.frame !== frame) {
			shownFor = { store: current, frame };
			show();
			return;
		}
		const timer = setTimeout(show, 150);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		void look;
		if (!host || !ground || !width || !height) return;
		const ctx = prepare(ground);
		if (!ctx) return;
		const colors = cssColors(host, MAP_COLORS);
		const density = Math.min(2, devicePixelRatio || 1);
		// Tiles replace the land when they are on and none failed; otherwise the land returns.
		drawLand(ctx, { width, height }, tiles && !failed ? null : land, placement, colors);
		if (tiles && !failed && store) {
			const boxes = store.drawable.map(({ tile, image }) => ({
				image,
				box: tileBox(frame, placement, tile)
			}));
			drawTiles(ctx, boxes, density, colors.wash);
		}
	});

	$effect(() => {
		void look;
		if (!host || !canvas || !width || !height) return;
		const ctx = prepare(canvas);
		if (!ctx) return;
		drawRoute(ctx, {
			width,
			height,
			series,
			plane,
			placement,
			swatches,
			range: focus.range,
			names,
			colors: cssColors(host, MAP_COLORS),
			font: getComputedStyle(host).fontFamily
		});
	});

	function near(event: PointerEvent) {
		const box = host!.getBoundingClientRect();
		const bucket = nearestBucket(plane, placement, [
			event.clientX - box.left,
			event.clientY - box.top
		]);
		focus.point(bucket === null ? null : series.starts[bucket]);
	}
</script>

<!-- The chart is the keyboard's way along the route; the map only adds the pointer's. -->
<div
	class="map"
	role="img"
	aria-label={label}
	bind:this={host}
	bind:clientWidth={width}
	bind:clientHeight={height}
	data-tiles={drawn}
	onpointermove={near}
	onpointerdown={near}
	onpointerleave={() => focus.point(null)}
>
	<canvas bind:this={ground}></canvas>
	<canvas bind:this={canvas}></canvas>
	{#if cursor}
		<i class="dot" style:transform={`translate(${cursor[0]}px, ${cursor[1]}px)`}></i>
	{/if}
</div>
{#if tiles}
	<p class="credit" style:bottom={`${pad.b - 22}px`}>
		<a href={tiles.attributionUrl} target="_blank" rel="external noopener noreferrer">
			{tiles.attribution}
		</a><span role="status">{failed ? ' · Tiles unavailable' : ''}</span>
	</p>
{/if}

<style>
	.map {
		position: absolute;
		inset: 0;
		cursor: crosshair;
		touch-action: none;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.dot {
		position: absolute;
		left: -9.5px;
		top: -9.5px;
		box-sizing: border-box;
		width: 19px;
		height: 19px;
		border: 2.5px solid var(--color-sheet-casing);
		border-radius: 50%;
		background: var(--color-sheet-ink);
		pointer-events: none;
	}
	.credit {
		position: absolute;
		right: 20px;
		z-index: 2;
		margin: 0;
		padding: 2px 8px;
		min-height: 24px;
		box-sizing: border-box;
		border-radius: 6px;
		background: var(--color-sheet-surface);
		color: var(--color-sheet-ink);
		font-size: 13px;
		line-height: 20px;
	}
	.credit a {
		color: inherit;
	}
	@media (max-width: 899px) {
		.credit {
			right: 8px;
		}
	}
</style>
