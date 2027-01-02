<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The picture of the Routes page: the chosen route as hills across the whole width, with the road you
ride in front of them, the part between the handles in color and the rest under a haze, and a flag
at both ends of it. The worker paints the land on two sheets; what belongs to the part is drawn between
them whenever a handle moves. Without heights only a crossing with a signpost stands there. The same
facts are in words beside it, so a screen reader skips the picture. The handles stay the page's own HTML.
-->
<script lang="ts">
	import EmptyLand from '$lib/ui/art/EmptyLand.svelte';
	import type { Person } from '$lib/ui/art/figure-files';
	import type { RouteScene } from '$lib/ui/art/route-land.js';
	import { ROUTES } from '$lib/ui/art/routes.js';
	import { paintRoute } from '$lib/ui/art/scenes';
	import { sidePictures } from '$lib/ui/art/side-pictures';
	import type { RouteShape } from '../../application/dto';
	import { landOf } from './land';

	/** What the page gives this picture. */
	let {
		shape,
		from,
		to,
		top,
		way,
		who
	}: {
		/** The hills; null when the route has no heights, or when there is no route. */
		shape: RouteShape | null;
		/** Where the part starts, as a share of the route from 0 to 1. */
		from: number;
		/** Where it ends, as a share. */
		to: number;
		/** Where the words above the hills end, in pixels from the top. */
		top: number;
		/** The height of the middle of the road, where the handles slide, in pixels from the top. */
		way: number;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
	} = $props();

	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** On a wide screen the hills stand further from the edges. */
	const wide = $derived(w >= 700);
	/** The room left and right of the route. */
	const side = $derived(wide ? 40 : 20);
	/** The route in this picture; null until the size is known or without heights. */
	const scene = $derived.by((): RouteScene | null => {
		if (!shape || !w || !h) return null;
		const foot = wide ? 90 : 76;
		const land = landOf(shape.heights, {
			width: w,
			height: h,
			// The flags stand above the road and must stay clear of the words.
			top: Math.min(top + 34, h - foot - 40),
			foot,
			side
		});
		const q = Math.min(2, Math.max(1, devicePixelRatio || 1));
		return { w, h, q, way, list: shape.heights.map((_, at) => [land.x(at), land.y(at)] as const) };
	});

	/** The land behind you, the chosen part, and the grass in front of you. */
	let back = $state<HTMLCanvasElement>();
	let middle = $state<HTMLCanvasElement>();
	let front = $state<HTMLCanvasElement>();
	/** The route that the sheets show now. */
	let painted = $state.raw<RouteScene | null>(null);
	/** You on the bike; null until the picture is there. */
	let you = $state.raw<ImageBitmap | null>(null);
	const pictures = sidePictures();
	$effect(() => {
		let active = true;
		void pictures.still('steady', who).then((picture) => active && (you = picture));
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const next = scene;
		const sheets = [back, front];
		if (!next) return;
		let active = true;
		paintRoute(next).then(
			(made) => {
				if (!active) return;
				sheets.forEach((sheet, i) => {
					if (!sheet) return;
					[sheet.width, sheet.height] = [made[i]!.width, made[i]!.height];
					sheet.getContext('2d')!.drawImage(made[i]!, 0, 0);
				});
				painted = next;
			},
			// Without the land the sky stays, with the words and the handles on it.
			() => undefined
		);
		return () => {
			active = false;
		};
	});
	$effect(() => {
		if (!middle || !painted) return;
		const { w: wide, h: high, q } = painted;
		const [width, height] = [Math.round(wide * q), Math.round(high * q)];
		if (middle.width !== width || middle.height !== height)
			[middle.width, middle.height] = [width, height];
		const ctx = middle.getContext('2d')!;
		ctx.setTransform(q, 0, 0, q, 0, 0);
		const long = wide - 2 * side;
		ROUTES.part(ctx, { ...painted, a: side + from * long, b: side + to * long }, you);
	});
</script>

<div class="land" aria-hidden="true" bind:clientWidth={w} bind:clientHeight={h}>
	{#if shape}
		<canvas bind:this={back}></canvas>
		<canvas bind:this={middle}></canvas>
		<canvas bind:this={front}></canvas>
	{:else}
		<EmptyLand name="crossing" {who} words={top} />
	{/if}
</div>

<style>
	.land {
		position: absolute;
		inset: 0;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
</style>
