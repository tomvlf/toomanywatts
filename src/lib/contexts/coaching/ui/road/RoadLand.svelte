<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The land behind the road. It lives exactly as long as its drawing: the road makes a new one for each
new land (a key block), so the code that moves the hills never holds a drawing that is gone.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import type { RoadDrawing } from '$lib/ui/art/road.js';

	let {
		land,
		at,
		split = false
	}: {
		/** The drawing with the function that moves it. */
		land: RoadDrawing;
		/** The place of the bike, counted in weeks. */
		at: number;
		/** Whether water moves one half of its hills and weeks per frame. */
		split?: boolean;
	} = $props();

	/** The land this was made for: a newer one belongs to the next component, not to this drawing. */
	const mine = untrack(() => land);
	/** The part of the page that holds the drawing. */
	let ground: HTMLElement;
	/** The half of the water drawing that moves next. */
	let part: 0 | 1 = 0;
	/** Moves this drawing to the bike's place without a reactive effect per frame. */
	export function move(place: number, whole = false) {
		const svg = ground.querySelector('svg')!;
		if (!split) mine.move(svg, place);
		else if (whole) {
			mine.move(svg, place, 0);
			mine.move(svg, place, 1);
			part = 0;
		} else {
			mine.move(svg, place, part);
			part = part === 0 ? 1 : 0;
		}
	}
	onMount(() => move(at, true));
</script>

<div class="ground" bind:this={ground}>
	<Drawing art={mine.art} box={mine.box} class="land" />
</div>

<style>
	.ground {
		position: absolute;
		inset: 0;
	}
	.ground :global(.land) {
		width: 100%;
		height: 100%;
	}
</style>
