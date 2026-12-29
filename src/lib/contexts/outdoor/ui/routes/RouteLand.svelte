<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The picture of the Routes page: the chosen route as hills across the whole width, with the road you
ride in front of them, the part between the handles in color and the rest under a haze, and a flag
at both ends of it. Without heights only the far land with a signpost stands there. The same facts
are in words beside it, so a screen reader skips the picture. The land is ROUTES of src/lib/ui/art;
the handles stay the page's own HTML.
-->
<script lang="ts">
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { ROUTES } from '$lib/ui/art/routes.js';
	import type { RouteShape } from '../../application/dto';
	import { landOf } from './land';

	/** What the page gives this picture. */
	let {
		shape,
		from,
		to,
		top,
		way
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
	} = $props();

	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** On a wide screen the hills stand further from the edges. */
	const wide = $derived(w >= 700);
	/** The hills in this picture; null until the size is known or without heights. */
	const land = $derived.by(() => {
		if (!shape || !w || !h) return null;
		const foot = wide ? 90 : 76;
		return landOf(shape.heights, {
			width: w,
			height: h,
			// The flags stand above the road and must stay clear of the words.
			top: Math.min(top + 34, h - foot - 40),
			foot,
			side: wide ? 40 : 20
		});
	});
	/** The heights as points [x, y], from left to right. */
	const list = $derived(
		land && shape
			? shape.heights.map((_, place) => [land.x(place), land.y(place)] as const)
			: null
	);
	/** The land in a part behind and a part before the stretch to ride. */
	const scene = $derived(list ? ROUTES.land({ w, h, list, way }) : null);
	/** The last place of the route. */
	const last = $derived((shape?.heights.length ?? 1) - 1);
	/** The stretch between the handles, in pixels; drawn again whenever a handle moves. */
	const stretch = $derived(scene && land ? scene.part(land.x(from * last), land.x(to * last)) : '');
	/** Without heights: the far land with a signpost and no names on it. */
	const bare = $derived(!list && w > 0 && h > 0 ? ROUTES.none(w, h) : null);
</script>

<div class="land" bind:clientWidth={w} bind:clientHeight={h}>
	{#if scene}
		<Drawing art={scene.back} box={[0, 0, w, h]} class="fill" />
		<Drawing art={stretch} box={[0, 0, w, h]} class="fill" />
		<Drawing art={scene.front} box={[0, 0, w, h]} class="fill" />
	{:else if bare}
		<Drawing art={bare} box={[0, 0, w, h]} class="fill" />
	{/if}
</div>

<style>
	.land {
		position: absolute;
		inset: 0;
	}
	.land > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
</style>
