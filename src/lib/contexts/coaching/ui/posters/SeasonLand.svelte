<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The land of a goal with the season as its hill, and you on it. The worker paints the land for the season
in `place`; while the hill changes, the painting that is there follows `ys` column by column. Until the
first painting is there you see the color of the sky.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { Person } from '$lib/ui/art/figure-files';
	import { goalSport } from '$lib/ui/art/goal-names';
	import type { SeasonScene } from '$lib/ui/art/goal-season.js';
	import { paintSeason } from '$lib/ui/art/scenes';
	import { VIEW } from '$lib/ui/art/scene-view.js';
	import { sidePictures } from '$lib/ui/art/side-pictures';
	import { SIDES } from '$lib/ui/art/sides.js';
	import { POSTERS, type PosterId } from './poster';
	import { POINTS, heightAt, type Ridge } from './ridge';

	let {
		art,
		sport: planned,
		w,
		h,
		title = 0,
		pad,
		place,
		ys = place.ys,
		weeks,
		done = null,
		me = null,
		who
	}: {
		/** The goal. */
		art: PosterId;
		/** The plan's first sport, for a goal that can be both, such as "Get fitter". */
		sport?: string;
		/** The size in pixels; both are more than 0. */
		w: number;
		h: number;
		/** Where the words above the picture end, in pixels. */
		title?: number;
		/** The flat part at both sides of the hill. */
		pad: number;
		/** The hill of the season. */
		place: Ridge;
		/** The hill as it is now, on its way to `place`. */
		ys?: readonly number[];
		/** How many weeks the season has. */
		weeks: number;
		/** The point of today; null before the start. */
		done?: number | null;
		/** The point where you are; null for the start. */
		me?: number | null;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
	} = $props();

	/** How long the size has to hold still before the land is painted again, in milliseconds. */
	const SETTLE = 120;
	/** The width of a column that moves as one piece, in canvas pixels. */
	const COLUMN = 6;
	/** How much room a picture of you takes behind you and ahead of you, in cm. */
	const ROOM = { ride: [94, 98], run: [70, 70], swim: [162, 98], row: [256, 256] } as const;

	/** The canvas on the page. */
	let canvas: HTMLCanvasElement;
	/** The pictures of you. */
	const you = sidePictures();
	/** The picture of you; null until it is read. */
	let picture = $state.raw<ImageBitmap | null>(null);
	/** What the worker painted; null until the first time. */
	let shown = $state.raw<Readonly<{ scene: SeasonScene; layers: ImageBitmap[] }> | null>(null);

	/** The name of the land. */
	const goal = $derived(POSTERS[art].palette);
	/** How you go through it. */
	const sport = $derived(
		planned === 'run' && goalSport(goal) === 'ride' ? ('run' as const) : goalSport(goal)
	);
	/** What you look like. */
	const figure = $derived(sport === 'ride' ? ('steady' as const) : sport);
	/** What the worker has to paint, as text: the same season twice is one painting. */
	const wanted = $derived(
		JSON.stringify({
			goal,
			w,
			h,
			q: Math.min(2, Math.max(1, devicePixelRatio || 1)),
			title: Math.round(title),
			ys: place.ys.map((y) => Math.round(y * 10) / 10),
			pad,
			high: place.high,
			low: place.low,
			done: done === null ? null : done / (POINTS - 1),
			weeks
		} satisfies SeasonScene)
	);

	$effect(() => {
		const asked = wanted;
		const scene = JSON.parse(asked) as SeasonScene;
		let active = true;
		const before = untrack(() => shown?.scene);
		const resized = before?.goal === scene.goal && (before.w !== scene.w || before.h !== scene.h);
		const timer = setTimeout(
			() =>
				paintSeason(scene).then(
					(layers) => {
						if (!active) return layers.forEach((layer) => layer.close());
						shown?.layers.forEach((layer) => layer.close());
						shown = { scene, layers };
					},
					// Without the painting the color of the sky stays.
					() => undefined
				),
			resized ? SETTLE : 0
		);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});
	$effect(() => {
		let active = true;
		void you.still(figure, who).then((read) => {
			if (active) picture = read;
		});
		return () => {
			active = false;
		};
	});

	/** Copies the hill; where it is not at its own height yet, each column moves with the road on it. */
	function copyHill(ctx: CanvasRenderingContext2D, hill: ImageBitmap, scene: SeasonScene) {
		const { q } = scene;
		const moves = ys.some((y, i) => Math.abs(y - scene.ys[i]!) > 0.4);
		if (!moves) return ctx.drawImage(hill, 0, 0);
		for (let x = 0; x < hill.width; x += COLUMN) {
			const at = (x + COLUMN / 2) / q;
			const own = Math.round((heightAt(scene.ys, at, w, pad) + 16) * q);
			const now = Math.round((heightAt(ys, at, w, pad) + 16) * q);
			const foot = hill.height;
			// The road and what stands on it keep their form; the ground below it stretches.
			ctx.drawImage(hill, x, 0, COLUMN, own, x, now - own, COLUMN, own);
			ctx.drawImage(hill, x, own, COLUMN, foot - own, x, now, COLUMN, foot - now);
		}
	}
	/** How large you are, in pixels for one cm. */
	const k = $derived(VIEW.seasonOf({ w, h, sport }).k);
	/** Where you are, from the left; the whole picture of you fits. */
	const x = $derived(
		Math.min(
			w - ROOM[sport][1] * k,
			Math.max(ROOM[sport][0] * k, me === null ? pad + 60 * k : place.x(me))
		)
	);
	$effect(() => {
		const made = shown;
		const q = made?.scene.q ?? 1;
		const [W, H] = [Math.round(w * q), Math.round(h * q)];
		if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, W, H);
		// The land of another goal, or of another size, is not this one.
		if (!made || made.scene.goal !== goal || made.scene.w !== w || made.scene.h !== h) return;
		const [back, hill] = made.layers;
		ctx.drawImage(back!, 0, 0);
		copyHill(ctx, hill!, made.scene);
		ctx.setTransform(q, 0, 0, q, 0, 0);
		const view = { w, ...VIEW.onSeason((at) => heightAt(ys, at, w, pad), { x, k, sport }) };
		SIDES.ride(ctx, view, { figure, picture });
		if (sport === 'swim' && picture) SIDES.foam(ctx, view.cx, view.base, k);
	});
	$effect(() => () => shown?.layers.forEach((layer) => layer.close()));
</script>

<canvas
	bind:this={canvas}
	aria-hidden="true"
	data-at={shown && picture ? Math.round((x / w) * 100) / 100 : undefined}
></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
