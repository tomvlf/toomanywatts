<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The map of "Watch it grow": drawn land on this thread, OpenStreetMap over it when the
	// athlete turned that on in Settings, and the roads as finished pictures from a worker.
	// While the map moves, the last picture moves along and the next one is asked for as soon
	// as the worker is free, so a slow phone draws fewer pictures instead of lagging behind.
	import { settled } from '$lib/shared-kernel/types';
	import { onMount } from 'svelte';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { cssChannels, cssColors } from '$lib/ui/css-color';
	import type { GrowRenderer, WorldBox } from '../../application/dto';
	import { listenToMoves, ZOOM_STEP } from '../map/gestures';
	import { tileGround } from '../map/tile-ground';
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
	} from '../map/viewport';
	import { drawLand, landPlace, landSquare } from './land';
	import { messages } from '../messages';

	/** The map's words. */
	const m = messages();

	let {
		renderer,
		roads,
		details = 0,
		onlook,
		known,
		shown,
		home,
		tiles = null,
		moved = $bindable(false),
		resume = null,
		mark = null,
		ontap,
		onfail
	}: {
		/** Null when it could not start; the page closes it. */
		renderer: GrowRenderer | null;
		/** How many sets of roads it was given; 0 before the first. */
		roads: number;
		/** How many pieces of street detail it was given. */
		details?: number;
		/** The map looks somewhere else, or at other roads. */
		onlook?: (view: MapView, size: MapSize) => void;
		/** The months up to the chosen one; see `monthsAt`. */
		known: number;
		/** How many months are drawn. */
		shown: number;
		/** Where the map opens; undefined while that is still being read, null when nowhere. */
		home: WorldBox | null | undefined;
		/** The opt-in map under the roads, or null for the drawn land alone. */
		tiles?: TileLayerDto | null;
		/** Whether the athlete moved the map away from where it opened. */
		moved?: boolean;
		/** Where the athlete left the map; it opens there instead of at home. */
		resume?: MapView | null;
		/** The road asked about, on the world square. */
		mark?: Readonly<{ x: number; y: number }> | null;
		/** A press on the map, on the world square, with a finger's width there. */
		ontap?: (x: number, y: number, reach: number) => void;
		/** Called when the roads cannot be drawn. */
		onfail: (reason: string) => void;
	} = $props();

	/** Single streets; closer in, a road is wider than what GPS knows about it. */
	const MAX_SCALE = zoomScale(18);
	/** An area is never opened closer than this, however short the ride. */
	const FIT_SCALE = zoomScale(14);
	/** Without any ride: plain land, somewhere. */
	const NOWHERE: MapView = { x: 0.51, y: 0.33, scale: zoomScale(11) };
	/** Pictures are drawn twice as fine as the screen counts, up to this many pixels. */
	const MOST_PIXELS = 4_000_000;
	/** Rest between two pictures while the map moves. */
	const PAUSE_MS = 60;
	/** How long a movement to another place takes, in milliseconds. */
	const FLIGHT_MS = 420;
	/** How far beside a road a finger may land, in CSS pixels. */
	const FINGER_PX = 14;
	/** The map asks for tiles once it stood still this long. */
	const REST_MS = 150;

	/** The part of the page that holds the map. */
	let frame: HTMLElement;
	/** The drawing of the land. */
	let landCanvas: HTMLCanvasElement;
	/** The drawing of the map pictures. */
	let tilesCanvas = $state<HTMLCanvasElement>();
	/** The drawing of the roads. */
	let linesCanvas: HTMLCanvasElement;
	/** The ring around the road that was tapped. */
	let ring = $state<HTMLElement>();
	/** The size of the map, in pixels. */
	let size: MapSize = { width: 0, height: 0 };
	/** Where the map looks; null before it opens. */
	let view: MapView | null = null;
	/** The pattern of the land, made once. */
	let square: HTMLCanvasElement | null = null;
	/** What the picture on screen shows. */
	let drawn: { view: MapView; size: MapSize } | null = null;
	/** The number of the drawing that is waiting. */
	let paintQueued = 0;
	/** The number of the movement that is waiting. */
	let flight = 0;

	/* ---- OpenStreetMap: after the roads, and only for a view that stands still ---- */
	let ground: ReturnType<typeof tileGround> | null = null;
	/** How many map pictures are on screen. */
	let tilesDrawn = $state(0);
	/** Whether a map picture could not be loaded. */
	let tilesFailed = $state(false);
	/** The first picture of the roads is up, or will never come. */
	let roadsDone = false;
	/** Waits until the map stands still. */
	let rest: ReturnType<typeof setTimeout> | undefined;
	/** Asks for the map pictures in view. */
	function askTiles() {
		clearTimeout(rest);
		if (roadsDone && home && view && size.width) ground?.show(view, size);
	}

	/** Room for the words above the roads on a narrow map, and beside them on a wide one. */
	const padding = () =>
		size.width < 700
			? { top: Math.min(180, size.height * 0.36), right: 16, bottom: 16, left: 16 }
			: { top: 40, right: 32, bottom: 32, left: Math.min(380, size.width * 0.3) };

	/** A canvas shows once it has a place, so the land does not jump when the map opens. */
	const place = (canvas: HTMLCanvasElement, at: { x: number; y: number; scale: number }) => {
		canvas.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale})`;
		canvas.style.visibility = 'visible';
	};

	/** Put land and picture where the view is now, once per screen frame. */
	function paint() {
		paintQueued ||= requestAnimationFrame(() => {
			paintQueued = 0;
			if (!view || !size.width) return;
			place(landCanvas, landPlace(view, size));
			if (ring && mark) {
				const [x, y] = [(mark.x - view.x) * view.scale, (mark.y - view.y) * view.scale];
				ring.style.transform = `translate(${x + size.width / 2}px, ${y + size.height / 2}px)`;
			}
			const under = ground?.place(view, size);
			if (under && tilesCanvas) place(tilesCanvas, under);
			if (!drawn) return;
			place(linesCanvas, placement(drawn, view, size));
		});
	}

	/* ---- pictures of the roads: one at a time, always the newest wish next ---- */
	let busy = false;
	/** True when another picture is wanted after this one. */
	let again = false;
	/** Asks the worker for a picture of the roads. */
	async function draw() {
		if (!renderer || !roads || !home || !view || !size.width) return;
		if (busy) {
			again = true;
			return;
		}
		busy = true;
		const [at, box] = [view, size];
		const density = Math.min(2, Math.sqrt(MOST_PIXELS / (box.width * box.height)));
		const picture = await settled(() =>
			renderer!.draw({
				left: at.x - box.width / 2 / at.scale,
				top: at.y - box.height / 2 / at.scale,
				scale: at.scale * density,
				width: Math.round(box.width * density),
				height: Math.round(box.height * density),
				density,
				known,
				shown
			})
		);
		busy = false;
		// The page was left meanwhile.
		if (!linesCanvas) return;
		if (picture.ok) {
			linesCanvas.getContext('bitmaprenderer')?.transferFromImageBitmap(picture.value);
			linesCanvas.style.width = `${box.width}px`;
			linesCanvas.style.height = `${box.height}px`;
			drawn = { view: at, size: box };
			paint();
		} else onfail(picture.error);
		if (tiles && !roadsDone) {
			// Once the roads are on screen, not in the frame that puts them there.
			requestAnimationFrame(() => {
				roadsDone = true;
				clearTimeout(rest);
				rest = setTimeout(askTiles);
			});
		}
		if (!again) return;
		again = false;
		setTimeout(draw, PAUSE_MS);
	}

	/* ---- moving ---- */
	function look(next: MapView) {
		view = next;
		paint();
		void draw();
		if (home) onlook?.(next, size);
		clearTimeout(rest);
		rest = setTimeout(askTiles, REST_MS);
	}
	/** Show a whole area: at once when opening, in one movement when asked for. */
	function show(box: WorldBox, jump: boolean) {
		cancelAnimationFrame(flight);
		if (!size.width) return;
		const to = fitBox(box, size, padding(), FIT_SCALE);
		if (jump || !view || matchMedia('(prefers-reduced-motion: reduce)').matches) return look(to);
		const from = view;
		const start = performance.now();
		/** Called for every picture while the map plays. */
		const step = (now: number) => {
			const t = Math.min(1, Math.max(0, (now - start) / FLIGHT_MS));
			look(between(from, to, 1 - (1 - t) ** 3));
			if (t < 1) flight = requestAnimationFrame(step);
		};
		flight = requestAnimationFrame(step);
	}
	/** Moves the map because the athlete asked for it. */
	function byHand(change: (now: MapView) => MapView) {
		if (!view || !home) return;
		cancelAnimationFrame(flight);
		moved = true;
		look(change(view));
	}
	/** What a finger, a wheel or a key can do. */
	const moves = {
		pan: (dx: number, dy: number) => byHand((now) => panBy(now, dx, dy, size, MAX_SCALE)),
		zoom: (factor: number, point = { x: size.width / 2, y: size.height / 2 }) =>
			byHand((now) => zoomAt(now, factor, point, size, MAX_SCALE)),
		tap: (point = { x: size.width / 2, y: size.height / 2 }) => {
			if (!view || !home) return;
			const { x, y, scale } = view;
			ontap?.(
				x + (point.x - size.width / 2) / scale,
				y + (point.y - size.height / 2) / scale,
				FINGER_PX / scale
			);
		}
	};
	/** Goes closer. */
	export const zoomIn = () => moves.zoom(ZOOM_STEP);
	/** Goes farther away. */
	export const zoomOut = () => moves.zoom(1 / ZOOM_STEP);
	/** Back to where the map opened. */
	export function goHome() {
		if (!home) return;
		moved = false;
		show(home, false);
	}
	/** Goes to a part of the map. */
	export function goTo(box: WorldBox) {
		moved = true;
		show(box, false);
	}

	/** Open on home; a view the athlete chose stays when new roads arrive. */
	function open() {
		if (home === undefined || !size.width) return;
		if (home === null) look(NOWHERE);
		else if (resume && !view) {
			moved = true;
			look(clampView(resume, size, MAX_SCALE));
		} else if (!moved || !view) show(home, true);
		else look(clampView(view, size, MAX_SCALE));
	}

	onMount(() => {
		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			if (!width || !height) return;
			size = { width, height };
			square ??= landSquare(
				Object.values(
					cssColors(frame, {
						one: '--heatmap-land-1',
						two: '--heatmap-land-2',
						three: '--heatmap-land-3',
						four: '--heatmap-land-4'
					})
				)
			);
			drawLand(landCanvas, square, size);
			open();
		});
		observer.observe(frame);
		const stopMoves = listenToMoves(frame, moves);
		roadsDone = !renderer;
		if (tiles && tilesCanvas) {
			const night = cssColors(frame, {
				ground: '--heatmap-night-ground',
				names: '--heatmap-night-names'
			});
			ground = tileGround(
				tilesCanvas,
				tiles,
				{ ground: cssChannels(night.ground), names: cssChannels(night.names) },
				(state) => {
					tilesDrawn = state.drawn;
					tilesFailed = state.failed;
					paint();
				}
			);
		}
		// Tiles that failed without a connection are asked for again when it is back.
		addEventListener('online', askTiles);
		return () => {
			observer.disconnect();
			stopMoves();
			removeEventListener('online', askTiles);
			clearTimeout(rest);
			ground?.close();
			ground = null;
			cancelAnimationFrame(paintQueued);
			cancelAnimationFrame(flight);
		};
	});

	$effect(() => {
		void home;
		open();
	});
	$effect(() => {
		void [mark, ring];
		paint();
	});
	$effect(() => {
		void [roads, details, known, shown];
		void draw();
	});
</script>

<!-- Pointer, wheel and keys move it; the buttons beside it do the same without either. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="map"
	bind:this={frame}
	role="application"
	aria-label={m.map_of_your_roads}
	aria-keyshortcuts="Enter"
	tabindex={home ? 0 : -1}
	data-tiles={tilesDrawn}
>
	<canvas bind:this={landCanvas} aria-hidden="true"></canvas>
	{#if tiles}<canvas bind:this={tilesCanvas} aria-hidden="true"></canvas>{/if}
	<canvas class="lines" bind:this={linesCanvas} hidden={!home} aria-hidden="true"></canvas>
	{#if mark}<i class="ring" bind:this={ring}></i>{/if}
</div>
{#if tiles && home}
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
		background: var(--heatmap-land-1);
		cursor: grab;
		touch-action: none;
	}
	.map:active {
		cursor: grabbing;
	}
	.map:focus-visible {
		outline: 3px solid var(--heatmap-play);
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
	.ring {
		position: absolute;
		top: -14px;
		left: -14px;
		box-sizing: border-box;
		width: 28px;
		height: 28px;
		border: 4px solid var(--heatmap-ink);
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--heatmap-land-1);
		pointer-events: none;
	}
	.lines[hidden] {
		display: none;
	}
	.credit {
		position: absolute;
		right: 0;
		bottom: 0;
		margin: 0;
		padding: 0 8px;
		border-start-start-radius: 8px;
		background: var(--heatmap-strip);
		color: var(--heatmap-year);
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
