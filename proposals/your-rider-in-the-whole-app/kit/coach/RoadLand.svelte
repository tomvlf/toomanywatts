<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The land behind the road. It lives exactly as long as its drawing: the road makes a new one for each
new land (a key block), so the code that moves the hills never holds a drawing that is gone.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import type { RoadDrawing } from '$lib/ui/art/road.js';

	let {
		land,
		at
	}: {
		/** The drawing with the function that moves it. */
		land: RoadDrawing;
		/** The place of the bike, counted in weeks. */
		at: number;
	} = $props();

	/** The land this was made for: a newer one belongs to the next component, not to this drawing. */
	const mine = untrack(() => land);
	/** The part of the page that holds the drawing. */
	let ground: HTMLElement;
	$effect(() => mine.move(ground.querySelector('svg')!, at));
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
