<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SvelteMap } from 'svelte/reactivity';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { messages } from '../messages';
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
	import { browserTile, tileBox, tileCover, tileStore } from '../map/tiles';

	/**
	 * The route on contour land made from its own altitudes, or on OpenStreetMap tiles when
	 * the athlete opted in in Settings. Land, route and cursor are separate layers, so sliding
	 * along the route repaints neither of the others. Tiles are requested only for the opt-in
	 * layer; when they cannot load, the land returns and the credit says so.
	 *
	 * The map can be panned and zoomed: one finger reads the route, two fingers pan and pinch,
	 * the mouse wheel zooms toward the pointer, a mouse drag on empty space pans, and a
	 * double-tap or double-click resets to the fitted view.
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
		/** The measurements along the route. */
		series: SheetSeries;
		/** The route as a flat drawing. */
		plane: RoutePlane;
		/** Where the plane lies on the Web Mercator world square. */
		frame: PlaneFrame;
		/** Null until the worker made it, and for a track without altitudes. */
		land: Land | null;
		/** The opt-in tile layer, or null for the offline land. */
		tiles: TileLayerDto | null;
		/** What the color of the route shows. */
		color: RouteColor;
		/** The names of the climbs. */
		names: readonly MapName[];
		/** What the reader looks at: a moment or a part. */
		focus: SheetFocus;
		/** The room to keep free around the route. */
		pad: Pad;
		/** What the controls in the top right corner cover, in pixels. */
		corner: Readonly<{ width: number; height: number }>;
		/** What the map is, for people who hear the page. */
		label: string;
	} = $props();
	/** The page's words. */
	const m = messages();

	/** The part of the page that holds the map. */
	let host = $state<HTMLElement>();
	/** The drawing of the land. */
	let ground = $state<HTMLCanvasElement>();
	/** The drawing of the route. */
	let canvas = $state<HTMLCanvasElement>();
	/** The width, in pixels. */
	let width = $state(0);
	/** The height, in pixels. */
	let height = $state(0);
	/** Raised when the scheme or the typeface changed: canvases do not follow CSS by themselves. */
	let look = $state(0);
	/** Loaded tiles in view, for the data-tiles attribute; and whether any failed. */
	let drawn = $state(0);
	/** Whether a piece of the map could not be loaded. */
	let failed = $state(false);

	/* View transform: null means the fitted view (basePlacement). Once the athlete pans or
	 * zooms, the effective placement is stored directly so zooming toward a point is simple. */
	let viewScale = $state<number | null>(null);
	/** How far the map is moved from the left, in pixels. */
	let viewLeft = $state<number | null>(null);
	/** How far the map is moved from the top, in pixels. */
	let viewTop = $state<number | null>(null);
	/** True while a mouse drag pans the map: swaps the cursor to grabbing. */
	let panning = $state(false);

	/** Where the map stands when all of the route is in view. */
	const basePlacement = $derived(
		placeClear(
			plane,
			names.map(({ at }) => bucketAt(series, at)),
			width,
			height,
			pad,
			corner
		)
	);
	/** Where the map stands now. */
	const placement = $derived.by(() => {
		const base = basePlacement;
		if (viewScale === null) return base;
		return { scale: viewScale, left: viewLeft ?? base.left, top: viewTop ?? base.top };
	});
	/** The color of each piece of the route. */
	const swatches = $derived(routeSwatches(series, color));
	/** Where the reading dot stands; null when there is none. */
	const cursor = $derived.by(() => {
		const point = focus.cursor === null ? null : plane[bucketAt(series, focus.cursor)];
		return point ? toScreen(placement, point) : null;
	});

	$effect(() => {
		/** Asks for a new drawing. */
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
		/** Loads and shows the map pieces in view. */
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

	/* --- Pan and zoom ------------------------------------- */

	/** Active pointers by pointerId, in map-local pixels. */
	const pointers = new SvelteMap<number, { x: number; y: number }>();
	/** What the fingers or the mouse are doing. */
	let gesture: 'none' | 'pan' | 'panzoom' = 'none';
	/** Where a move began; null when there is none. */
	let panStart: { x: number; y: number; left: number; top: number } | null = null;
	/** Where a move with two fingers began; null when there is none. */
	let pinchStart: {
		/** How far the fingers were apart, in pixels. */
		dist: number;
		/** The middle between the fingers, from the left. */
		midX: number;
		/** The middle between the fingers, from the top. */
		midY: number;
		/** How large the map was. */
		scale: number;
		/** How far the map was moved from the left. */
		left: number;
		/** How far the map was moved from the top. */
		top: number;
	} | null = null;
	/** The last tap, to notice a double tap. */
	let lastTap: { time: number; x: number; y: number } | null = null;

	/** The event position in map-local pixels. */
	function localPoint(event: PointerEvent | WheelEvent | MouseEvent): [number, number] {
		const box = host!.getBoundingClientRect();
		return [event.clientX - box.left, event.clientY - box.top];
	}

	/** Keep the route's centre within the viewport plus a margin, so the map cannot fly away. */
	function clampView() {
		if (viewScale === null) return;
		let x0 = Infinity;
		let x1 = -Infinity;
		let y0 = Infinity;
		let y1 = -Infinity;
		for (const point of plane) {
			if (!point) continue;
			const [sx, sy] = toScreen(placement, point);
			x0 = Math.min(x0, sx);
			x1 = Math.max(x1, sx);
			y0 = Math.min(y0, sy);
			y1 = Math.max(y1, sy);
		}
		if (x0 === Infinity) return;
		const margin = 120;
		const cx = (x0 + x1) / 2;
		const cy = (y0 + y1) / 2;
		const clampedCx = Math.max(-margin, Math.min(width + margin, cx));
		const clampedCy = Math.max(-margin, Math.min(height + margin, cy));
		const dx = clampedCx - cx;
		const dy = clampedCy - cy;
		if (dx !== 0 || dy !== 0) {
			viewLeft = (viewLeft ?? basePlacement.left) + dx;
			viewTop = (viewTop ?? basePlacement.top) + dy;
		}
	}

	/** Zoom by `factor`, keeping the plane point under (px, py) fixed on screen. */
	function zoomAt(px: number, py: number, factor: number) {
		const current = placement;
		const planeX = (px - current.left) / current.scale;
		const planeY = (py - current.top) / current.scale;
		const minScale = basePlacement.scale * 0.5;
		const maxScale = basePlacement.scale * 8;
		const newScale = Math.max(minScale, Math.min(maxScale, current.scale * factor));
		viewScale = newScale;
		viewLeft = px - planeX * newScale;
		viewTop = py - planeY * newScale;
		clampView();
	}

	/** Back to the fitted view. */
	function resetView() {
		viewScale = null;
		viewLeft = null;
		viewTop = null;
	}

	/** Reads the route near the finger. */
	function near(event: PointerEvent) {
		const [x, y] = localPoint(event);
		const bucket = nearestBucket(plane, placement, [x, y]);
		focus.point(bucket === null ? null : series.starts[bucket]);
	}

	/** Begins reading, moving or zooming. */
	function onPointerDown(event: PointerEvent) {
		const [x, y] = localPoint(event);

		// Double-tap on touch resets the view.
		if (event.pointerType === 'touch') {
			const now = Date.now();
			if (
				lastTap &&
				now - lastTap.time < 300 &&
				Math.abs(x - lastTap.x) < 30 &&
				Math.abs(y - lastTap.y) < 30
			) {
				resetView();
				lastTap = null;
				return;
			}
			lastTap = { time: now, x, y };
		}

		pointers.set(event.pointerId, { x, y });

		if (event.pointerType === 'touch') {
			if (pointers.size === 2) {
				// Two fingers: start a pan+zoom gesture.
				const [p1, p2] = [...pointers.values()];
				gesture = 'panzoom';
				pinchStart = {
					dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
					midX: (p1.x + p2.x) / 2,
					midY: (p1.y + p2.y) / 2,
					scale: placement.scale,
					left: placement.left,
					top: placement.top
				};
				focus.point(null);
			} else if (pointers.size === 1) {
				near(event);
			}
		} else if (event.pointerType === 'mouse') {
			const bucket = nearestBucket(plane, placement, [x, y]);
			if (bucket === null) {
				// Empty space: start panning. Freeze the current scale first.
				gesture = 'pan';
				panning = true;
				panStart = { x, y, left: placement.left, top: placement.top };
				if (viewScale === null) {
					viewScale = basePlacement.scale;
					viewLeft = basePlacement.left;
					viewTop = basePlacement.top;
				}
				host!.setPointerCapture(event.pointerId);
			} else {
				near(event);
			}
		}
	}

	/** Goes on reading, moving or zooming. */
	function onPointerMove(event: PointerEvent) {
		const [x, y] = localPoint(event);

		if (event.pointerType === 'touch') {
			if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x, y });
			if (gesture === 'panzoom' && pointers.size >= 2 && pinchStart) {
				const [p1, p2] = [...pointers.values()];
				const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
				const midX = (p1.x + p2.x) / 2;
				const midY = (p1.y + p2.y) / 2;
				const minScale = basePlacement.scale * 0.5;
				const maxScale = basePlacement.scale * 8;
				const newScale = Math.max(
					minScale,
					Math.min(maxScale, pinchStart.scale * (dist / pinchStart.dist))
				);
				// The plane point under the initial midpoint follows the current midpoint.
				const planeMidX = (pinchStart.midX - pinchStart.left) / pinchStart.scale;
				const planeMidY = (pinchStart.midY - pinchStart.top) / pinchStart.scale;
				viewScale = newScale;
				viewLeft = midX - planeMidX * newScale;
				viewTop = midY - planeMidY * newScale;
				clampView();
			} else if (pointers.size === 1) {
				near(event);
			}
		} else if (event.pointerType === 'mouse') {
			if (gesture === 'pan' && panStart) {
				viewLeft = panStart.left + (x - panStart.x);
				viewTop = panStart.top + (y - panStart.y);
				clampView();
			} else {
				near(event);
			}
		}
	}

	/** Ends reading, moving or zooming. */
	function onPointerUp(event: PointerEvent) {
		pointers.delete(event.pointerId);
		if (event.pointerType === 'mouse' && gesture === 'pan') {
			gesture = 'none';
			panning = false;
			panStart = null;
			if (host!.hasPointerCapture(event.pointerId)) host!.releasePointerCapture(event.pointerId);
		} else if (event.pointerType === 'touch') {
			if (gesture === 'panzoom' && pointers.size < 2) {
				gesture = 'none';
				pinchStart = null;
			}
			if (pointers.size === 0) {
				gesture = 'none';
				pinchStart = null;
			}
		}
	}

	/** Zooms with the mouse wheel. */
	function onWheel(event: WheelEvent) {
		event.preventDefault();
		const [x, y] = localPoint(event);
		zoomAt(x, y, Math.exp(-event.deltaY * 0.002));
	}

	/** Shows the whole route again. */
	function onDblClick() {
		resetView();
	}
</script>

<!-- The chart is the keyboard's way along the route; the map only adds the pointer's. -->
<div
	class={['map', { panning }]}
	role="group"
	aria-label={label}
	bind:this={host}
	bind:clientWidth={width}
	bind:clientHeight={height}
	data-tiles={drawn}
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={onPointerUp}
	onpointerleave={() => focus.point(null)}
	onwheel={onWheel}
	ondblclick={onDblClick}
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
		</a><span role="status">{failed ? m.tiles_unavailable : ''}</span>
	</p>
{/if}

<style>
	.map {
		position: absolute;
		inset: 0;
		cursor: grab;
		touch-action: none;
	}
	.map.panning {
		cursor: grabbing;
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
		background: var(--color-text);
		pointer-events: none;
	}
	.credit {
		position: absolute;
		right: 20px;
		z-index: 2;
		margin: 0;
		padding: 1px 6px;
		min-height: 20px;
		box-sizing: border-box;
		border-radius: 6px;
		background: var(--color-sheet-veil);
		color: var(--color-muted);
		font-size: 13px;
		line-height: 18px;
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
