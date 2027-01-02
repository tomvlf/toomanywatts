<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The canvas of a view of the Time machine. It asks the worker for the land and reads the pictures of you;
when they are there it calls `draw`, and again whenever `draw` changes. Until then the old picture stays.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { Person } from '$lib/ui/art/figure-files';
	import { paintTime } from '$lib/ui/art/scenes';
	import type { SidePose } from '$lib/ui/art/sides.js';
	import type { TimeScene } from '$lib/ui/art/time.js';
	import type { Draw, Painted, Shelf } from './shelf';

	let {
		scene,
		poses,
		moving = false,
		who,
		shelf,
		height,
		draw,
		ready = $bindable(false)
	}: {
		/** What the worker paints. */
		scene: TimeScene;
		/** Every way you are seen in this picture. */
		poses: readonly SidePose[];
		/** Whether you also move in it. */
		moving?: boolean;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The landscapes and pictures of the page. */
		shelf: Shelf;
		/** The height on the page in pixels, which can be a part of a pixel off. */
		height: number;
		/** Paints one frame. */
		draw: Draw;
		/** Whether the land that is asked for is on the canvas. */
		ready?: boolean;
	} = $props();

	/** How long to wait for the page to hold still before the land is painted, in milliseconds. */
	const [SETTLE_MS, RESIZE_MS] = [20, 120];
	/** The size of a land, with its canvas pixels for one of the page. */
	const sizeOf = (asked: TimeScene) => {
		const { w, h, q } = 'view' in asked ? asked.view : asked;
		return { w, h, q };
	};

	/** The canvas on the page. */
	let canvas: HTMLCanvasElement;
	/** What is on the canvas; null until the first land is there. */
	let shown = $state.raw<(Painted & Readonly<{ scene: TimeScene }>) | null>(null);
	/** The name of the land that the page waits for. */
	let wanted = '';

	/** Reads pictures of you by their pose; one that cannot be read is null. */
	async function read(open: (pose: SidePose, who: Person) => Promise<ImageBitmap | null>) {
		const all = await Promise.all(poses.map((pose) => open(pose, who)));
		return (pose: SidePose) => all[poses.indexOf(pose)] ?? null;
	}
	/** Gets everything that a picture needs, and puts it on the canvas. */
	async function load(next: TimeScene, name: string) {
		wanted = name;
		const land = JSON.stringify(next);
		const [layers, still, moves] = await Promise.all([
			// Without the land, you and the lines stand on the plain colors of the page.
			shelf.lands.get(land, () => paintTime(next)).catch(() => []),
			read(shelf.you.still),
			moving ? read(shelf.you.moves) : () => null
		]);
		if (name !== wanted) return;
		shelf.lands.show(land);
		shown = { scene: next, layers, still, moves };
		ready = true;
	}
	$effect(() => {
		const next = scene;
		const name = JSON.stringify([who, poses, moving, next]);
		if (name === wanted) return;
		ready = false;
		const before = untrack(() => shown && sizeOf(shown.scene));
		const { w, h } = sizeOf(next);
		const resized = before && (before.w !== w || before.h !== h);
		// A page that is being made smaller or larger would ask for a land at every step.
		const timer = setTimeout(() => void load(next, name), resized ? RESIZE_MS : SETTLE_MS);
		return () => clearTimeout(timer);
	});
	$effect(() => () => {
		wanted = '';
	});
	$effect(() => {
		if (!shown || !ready) return;
		const { w, h, q } = sizeOf(shown.scene);
		const [W, H] = [Math.round(w * q), Math.round(h * q)];
		if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(q, 0, 0, q, 0, 0);
		if (!shown.layers.length) ctx.clearRect(0, 0, w, h);
		draw(ctx, shown);
	});
</script>

<canvas bind:this={canvas} class={{ there: !!shown }} aria-hidden="true" style:height="{height}px"
></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0 0 auto;
		display: block;
		width: 100%;
		opacity: 0;
		pointer-events: none;
	}
	.there {
		opacity: 1;
	}
</style>
