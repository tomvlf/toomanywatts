<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The map of "Map and list": sea, land and rivers (or OpenStreetMap, when the athlete turned
	// that on in Settings) with every climb on it. A picture reaches a quarter past the screen on
	// each side. A phone too slow to redraw on every frame moves the last picture along and
	// draws a new one when the map rests.
	import { onMount } from 'svelte';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { cssChannels, cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { AtlasArea, AtlasClimb, AtlasGround } from '../../../application/dto';
	import { listenToMoves } from '../../map/gestures';
	import { tileGround } from '../../map/tile-ground';
	import {
		between,
		clampView,
		fitBox,
		panBy,
		placement,
		zoomAt,
		zoomScale,
		type MapSize,
		type MapView
	} from '../../map/viewport';
	import { groundPainter } from './ground';
	import { byWeight, climbsAt, NAMES_SCALE, type Free } from './marks';
	import { marksPainter } from './paint-marks';
	import { messages } from '../../messages';

	/** The map's words. */
	const m = messages();

	/** The part of the map a climb covers. */
	type Box = AtlasClimb['box'];

	let {
		climbs,
		areas,
		ground,
		tiles = null,
		chosen = null,
		free,
		resume = null,
		onmove,
		onrest,
		ontap
	}: {
		/** All climbs. */
		climbs: readonly AtlasClimb[];
		/** The regions with climbs. */
		areas: readonly AtlasArea[];
		/** Null until it is read; the map is then plain sea. */
		ground: AtlasGround | null;
		/** The map pictures from the internet; null when the athlete did not allow them. */
		tiles?: TileLayerDto | null;
		/** The climb that stands out. */
		chosen?: string | null;
		/** What the panel and the buttons leave of a map of this size. */
		free: (size: MapSize) => Free;
		/** Where the map opens; until then it shows nothing. */
		resume?: MapView | null;
		/** Moved by hand, not by `show`. */
		onmove: () => void;
		/** The map stands still here. */
		onrest: (view: MapView, size: MapSize) => void;
		/** Called when a climb is tapped. */
		ontap: (climb: AtlasClimb) => void;
	} = $props();

	/** The closest the map goes. */
	const MAX_SCALE = zoomScale(17);
	/** The closest the map goes by itself. */
	const FIT_SCALE = zoomScale(13);
	/** How far a picture reaches past each side of the screen, as a share of it. */
	const MARGIN = 0.25;
	/** The most pixels one picture may have, to spare memory. */
	const MOST_PIXELS = 4_000_000;
	/** How long a movement to another place takes, in milliseconds. */
	const FLIGHT_MS = 450;
	/** The map stands still after this many milliseconds. */
	const REST_MS = 120;
	/** A long pan gets a new picture at least this often. */
	const LONGEST_MS = 400;
	/** Pictures drawn faster than this are drawn on every frame. */
	const QUICK_MS = 7;

	/** The part of the page that holds the map. */
	let frame = $state<HTMLElement>();
	/** The drawing of land and rivers. */
	let groundCanvas: HTMLCanvasElement;
	/** The drawing of the map pictures. */
	let tilesCanvas = $state<HTMLCanvasElement>();
	/** The drawing of the climbs. */
	let marksCanvas: HTMLCanvasElement;
	/** The size of the map, in pixels. */
	let size: MapSize = { width: 0, height: 0 };
	/** Where the map looks; null before it opens. */
	let view: MapView | null = null;
	/** The number of the movement that is waiting. */
	let flight = 0;
	/** How many map pictures are on screen. */
	let tilesDrawn = $state(0);
	/** Whether a map picture could not be loaded. */
	let tilesFailed = $state(false);

	/** Where the map looked when a picture was drawn. */
	type Picture = { view: MapView; size: MapSize };
	/** One drawing, and what it shows. */
	type Layer = { canvas: HTMLCanvasElement; drawn: Picture | null };
	/** Land and rivers. */
	let groundLayer: Layer;
	/** The climbs. */
	let marksLayer: Layer;
	/** The map pictures; null when they are off. */
	let tileLayer: ReturnType<typeof tileGround> | null = null;

	/** The climbs, the most important first. */
	const sorted = $derived(byWeight(climbs));
	/** Draws the land; empty until the land is read. */
	const paintGround = $derived(ground && groundPainter(ground));
	/** Colors are read again for another scheme. */
	let scheme = $state(0);
	/** True once the map is on the page. */
	let ready = $state(false);
	/** How fine the picture is: more pixels on a sharp screen, but never too many. */
	const density = () =>
		Math.min(
			2,
			devicePixelRatio,
			Math.sqrt(MOST_PIXELS / (size.width * size.height * (1 + 2 * MARGIN) ** 2))
		);
	/** The colors, read from the page. */
	const colours = $derived.by(() => {
		void scheme;
		return ready && frame
			? cssColors(frame, {
					sea: '--color-climbs-sea',
					land: '--color-climbs-land',
					border: '--color-climbs-border',
					river: '--color-climbs-river',
					town: '--color-climbs-town',
					ridden: '--color-climbs-ridden',
					open: '--color-climbs-open',
					halo: '--color-surface',
					ink: '--color-text'
				})
			: null;
	});
	/** The width of the map, in pixels. */
	let width = $state(0);
	/** Draws the climbs; empty until the colors are known. */
	const paintMarks = $derived(
		colours &&
			frame &&
			width &&
			marksPainter(
				sorted,
				areas,
				ground?.towns ?? [],
				colours,
				getComputedStyle(frame).fontFamily,
				density()
			)
	);

	/* ---- pictures ---- */
	/** Size a canvas for one picture; setting the size also clears it, so only when it changed. */
	function prepare({ canvas }: Layer): { pen: CanvasRenderingContext2D; picture: Picture } | null {
		const pen = canvas.getContext('2d');
		if (!pen || !view || !size.width) return null;
		const picture = {
			width: Math.round(size.width * (1 + 2 * MARGIN)),
			height: Math.round(size.height * (1 + 2 * MARGIN))
		};
		const [across, down] = [picture.width * density(), picture.height * density()].map(Math.round);
		if (canvas.width !== across || canvas.height !== down) {
			canvas.width = across;
			canvas.height = down;
			canvas.style.width = `${picture.width}px`;
			canvas.style.height = `${picture.height}px`;
		}
		return { pen, picture: { view, size: picture } };
	}
	/** Moves a drawing to where it belongs now. */
	function place({ canvas, drawn }: Layer) {
		if (!view || !drawn) return;
		const at = placement(drawn, view, size);
		canvas.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale})`;
		canvas.style.visibility = 'visible';
	}
	/** Draws land and rivers. */
	function drawGround() {
		if (!paintGround || !colours) return;
		const ready = prepare(groundLayer);
		if (!ready) return;
		paintGround(ready.pen, ready.picture.view, ready.picture.size, density(), colours);
		groundLayer.drawn = ready.picture;
		place(groundLayer);
	}
	/** Draws the climbs. */
	function drawMarks() {
		if (!paintMarks) return;
		const ready = prepare(marksLayer);
		if (!ready) return;
		const edge = size.width * (1 + MARGIN) - 8;
		paintMarks(ready.pen, ready.picture.view, ready.picture.size, edge, chosen, !tilesDrawn);
		marksLayer.drawn = ready.picture;
		place(marksLayer);
	}

	/** How long the last full picture took. */
	let cost = Infinity;
	/** When the last picture was drawn, in milliseconds. */
	let drawnAt = 0;
	/** The number of the drawing that is waiting. */
	let queued = 0;
	/** Waits to draw the climbs after the land. */
	let late: ReturnType<typeof setTimeout> | undefined;
	/** Waits until the map stands still. */
	let rest: ReturnType<typeof setTimeout> | undefined;
	/** Ground and climbs in two tasks, so neither keeps a finger waiting. */
	function redraw() {
		clearTimeout(late);
		const start = performance.now();
		drawGround();
		const half = performance.now() - start;
		late = setTimeout(() => {
			const again = performance.now();
			drawMarks();
			drawnAt = performance.now();
			cost = half + drawnAt - again;
		}, 0);
	}
	/** Show the view on the next frame: drawn anew when that is quick, else the last picture moved. */
	function paint() {
		queued ||= requestAnimationFrame(() => {
			queued = 0;
			if (!view || !size.width) return;
			if (cost < QUICK_MS) {
				const start = performance.now();
				drawGround();
				drawMarks();
				drawnAt = performance.now();
				cost = drawnAt - start;
			} else {
				place(groundLayer);
				place(marksLayer);
				if (!flying && drawnAt && performance.now() - drawnAt > LONGEST_MS) {
					drawnAt = performance.now();
					redraw();
				}
			}
			const at = tileLayer?.place(view, size);
			if (at && tilesCanvas) {
				tilesCanvas.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale})`;
				tilesCanvas.style.visibility = 'visible';
			}
		});
	}
	/** Looks at another place. */
	function look(next: MapView) {
		view = next;
		paint();
		clearTimeout(rest);
		rest = setTimeout(() => {
			if (!view || flying) return;
			if (cost >= QUICK_MS) redraw();
			tileLayer?.show(view, size);
			onrest(view, size);
		}, REST_MS);
	}

	/* ---- moving ---- */
	let flying = false;
	/** Whether the athlete wants little movement on screen. */
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** Moves smoothly to another place. */
	function fly(to: MapView) {
		cancelAnimationFrame(flight);
		flying = false;
		if (!view || still()) return look(to);
		const from = view;
		const start = performance.now();
		flying = true;
		/** One step of the movement. */
		const step = (now: number) => {
			const t = Math.min(1, Math.max(0, (now - start) / FLIGHT_MS));
			if (t === 1) flying = false;
			look(between(from, to, 1 - (1 - t) ** 3));
			if (t < 1) flight = requestAnimationFrame(step);
		};
		flight = requestAnimationFrame(step);
	}
	/** Where to look so that a part of the map just fits. */
	const fitted = (box: Box) => {
		const { left, top, right, bottom } = free(size);
		return fitBox(
			box,
			size,
			{ left, top, right: size.width - right, bottom: size.height - bottom },
			FIT_SCALE
		);
	};
	/** A box asked for before the map had a size. */
	let wanted: Box | null = null;
	/** Go to a part of the map; at once when nothing shows yet. */
	export function show(box: Box) {
		if (!size.width) wanted = box;
		else fly(fitted(box));
	}
	/** Moves the map because the athlete asked for it. */
	function byHand(change: (now: MapView) => MapView) {
		if (!view) return;
		cancelAnimationFrame(flight);
		flying = false;
		onmove();
		look(change(view));
	}
	/** The middle of the free part of the map. */
	const middle = () => {
		const { left, top, right, bottom } = free(size);
		return { x: (left + right) / 2, y: (top + bottom) / 2 };
	};
	/** What a finger, a wheel or a key can do. */
	const moves = {
		pan: (dx: number, dy: number) => byHand((now) => panBy(now, dx, dy, size, MAX_SCALE)),
		zoom: (factor: number, point = middle()) =>
			byHand((now) => zoomAt(now, factor, point, size, MAX_SCALE)),
		tap: (point = middle()) => {
			if (!view) return;
			const found = climbsAt(sorted, view, size, point);
			if (!found.length) return;
			// Too close together to tell apart: go nearer first.
			if (found.length > 2 && view.scale < NAMES_SCALE) {
				onmove();
				fly(zoomAt(view, 4, point, size, MAX_SCALE));
			} else ontap(found[0]);
		}
	};
	/** Goes closer. */
	export const zoomIn = () => moves.zoom(2);
	/** Goes farther away. */
	export const zoomOut = () => moves.zoom(0.5);

	onMount(() => {
		if (!frame) return;
		groundLayer = { canvas: groundCanvas, drawn: null };
		marksLayer = { canvas: marksCanvas, drawn: null };
		ready = true;
		const observer = new ResizeObserver(([{ contentRect }]) => {
			if (!contentRect.width || !contentRect.height) return;
			size = { width: contentRect.width, height: contentRect.height };
			width = size.width;
			cost = Infinity;
			if (view) look(clampView(view, size, MAX_SCALE));
			else if (resume) look(clampView(resume, size, MAX_SCALE));
			else if (wanted) look(fitted(wanted));
			wanted = null;
		});
		observer.observe(frame);
		const stopMoves = listenToMoves(frame, moves);
		const stopScheme = onColorSchemeChange(() => scheme++);
		// Names measured in the fallback font are drawn again in the app's own.
		void document.fonts.ready.then(() => scheme++);
		/** Asks for the map pictures in view. */
		const askTiles = () => view && size.width && tileLayer?.show(view, size);
		addEventListener('online', askTiles);
		return () => {
			observer.disconnect();
			stopMoves();
			stopScheme();
			removeEventListener('online', askTiles);
			clearTimeout(rest);
			clearTimeout(late);
			cancelAnimationFrame(queued);
			cancelAnimationFrame(flight);
		};
	});
	// Tiles take the night colors of a dark scheme, so a change of scheme loads them anew.
	$effect(() => {
		const canvas = tilesCanvas;
		const palette = colours;
		if (!tiles || !canvas || !palette) return;
		const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
		const layer = tileGround(
			canvas,
			tiles,
			dark ? { ground: cssChannels(palette.land), names: cssChannels(palette.town) } : null,
			({ drawn, failed }) => {
				tilesDrawn = drawn;
				tilesFailed = failed;
				paint();
			}
		);
		tileLayer = layer;
		if (view && size.width) layer.show(view, size);
		return () => {
			layer.close();
			tileLayer = null;
			tilesDrawn = 0;
		};
	});
	$effect(() => {
		void [paintGround, paintMarks];
		redraw();
	});
	$effect(() => {
		void [chosen, tilesDrawn > 0];
		drawMarks();
	});
</script>

<!-- Pointer, wheel and keys move it; the buttons and the list do the same without either. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class={['map', { bare: !ground }]}
	bind:this={frame}
	role="application"
	aria-label={m.map_of_climbs}
	aria-keyshortcuts="Enter"
	tabindex="0"
	data-tiles={tilesDrawn}
>
	<canvas bind:this={groundCanvas} aria-hidden="true"></canvas>
	{#if tiles}<canvas bind:this={tilesCanvas} aria-hidden="true"></canvas>{/if}
	<canvas bind:this={marksCanvas} aria-hidden="true"></canvas>
</div>
{#if tiles}
	<p class="credit">
		<a href={tiles.attributionUrl} target="_blank" rel="external noopener noreferrer">
			{tiles.attribution}
		</a><span role="status">{tilesFailed ? m.tiles_unavailable : ''}</span>
	</p>
{/if}

<style>
	.map {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--color-climbs-sea);
		cursor: grab;
		touch-action: none;
	}
	/* The land is not here yet, or never came: no climb lies at sea. */
	.bare {
		background: var(--color-climbs-land);
	}
	.map:active {
		cursor: grabbing;
	}
	.map:focus-visible {
		outline-offset: -4px;
	}
	canvas {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: 0 0;
		visibility: hidden;
		pointer-events: none;
	}
	.credit {
		position: absolute;
		right: 0;
		bottom: var(--map-foot, 0);
		margin: 0;
		padding: 0 8px;
		border-start-start-radius: 8px;
		background: var(--color-surface);
		color: var(--color-muted);
		font-size: 13px;
		line-height: 18px;
	}
	.credit a {
		display: inline-block;
		min-height: 0;
		padding-block: 3px;
		color: inherit;
		font-weight: 500;
	}
</style>
