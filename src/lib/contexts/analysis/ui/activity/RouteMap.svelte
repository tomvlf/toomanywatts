<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { Land } from '../../application/queries/activity-streams';
	import type { RoutePlane } from '../../application/queries/route-spans';
	import type { Pad } from './sheet-chart';
	import type { SheetFocus } from './sheet-focus.svelte';
	import {
		MAP_COLORS,
		drawLand,
		drawRoute,
		nearestBucket,
		placeClear,
		routeSwatches,
		toScreen,
		type MapName,
		type RouteColor
	} from './sheet-map';
	import { bucketAt, type SheetSeries } from './sheet-series';

	/**
	 * The route on contour land made from its own altitudes: no tiles, no network. Land, route
	 * and cursor are separate layers, so sliding along the route repaints neither of the others.
	 */
	let {
		series,
		plane,
		land,
		color,
		names,
		focus,
		pad,
		corner,
		label
	}: {
		series: SheetSeries;
		plane: RoutePlane;
		/** Null until the worker made it, and for a track without altitudes. */
		land: Land | null;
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

	$effect(() => {
		void look;
		if (!host || !ground || !width || !height) return;
		const ctx = prepare(ground);
		if (ctx) drawLand(ctx, { width, height }, land, placement, cssColors(host, MAP_COLORS));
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
</style>
