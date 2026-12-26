<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The landscape that stands for an effort: a flat road is easy, a wall is all out.
-->
<script lang="ts">
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import type { Feel } from '../../application/dto';
	import { behindWords, small, type WordsBox } from './scenes';

	/**
	 * An effort's landscape filling its positioned parent. With `box` it stays clear of the words
	 * above it and the buttons below; without, it is the small picture of an effort button.
	 */
	let {
		feel,
		box = null,
		road = true
	}: { feel: Feel; box?: WordsBox | null; road?: boolean } = $props();

	/** The width it has, in pixels. */
	let w = $state(0);
	/** The height it has, in pixels. */
	let h = $state(0);
	/** The shapes to draw. */
	const shapes = $derived(
		box ? behindWords(feel, box, road) : w > 0 && h > 0 ? small(feel, w, h) : []
	);
</script>

<div class="scene" aria-hidden="true" bind:clientWidth={w} bind:clientHeight={h}>
	<svg viewBox="0 0 {box?.w ?? w} {box?.h ?? h}" preserveAspectRatio="none">
		<Shapes {shapes} />
	</svg>
</div>

<style>
	.scene {
		position: absolute;
		z-index: -1;
		inset: 0;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
