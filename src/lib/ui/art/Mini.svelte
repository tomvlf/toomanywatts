<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A small picture of a landscape, painted by the worker: a day of the week, or an effort in the Library.
Until it is there you see the color of its sky.
-->
<script lang="ts">
	import { VIEW, type ClimbName, type PlaceName, type WorkoutSteps } from './scene-view.js';
	import { paintMini } from './scenes';

	let {
		place,
		steps = null,
		w,
		h,
		red = false,
		class: own = ''
	}: {
		/** The landscape. */
		place: PlaceName | ClimbName;
		/** The workout, for its mountains; null without one. */
		steps?: WorkoutSteps | null;
		/** The size in pixels. */
		w: number;
		h: number;
		/** An all-out effort on the water, which has no place of its own. */
		red?: boolean;
		/** The class that places it. */
		class?: string;
	} = $props();

	/** The canvas on the page. */
	let canvas = $state<HTMLCanvasElement>();
	$effect(() => {
		const target = canvas;
		if (!target) return;
		let active = true;
		const q = Math.min(2, Math.max(1, devicePixelRatio || 1));
		paintMini({ place, peaks: VIEW.peaksOf(steps ?? []), w, h, q, red }).then(
			(picture) => {
				if (!active) return;
				[target.width, target.height] = [picture.width, picture.height];
				target.getContext('2d')!.drawImage(picture, 0, 0);
			},
			// Without the painting the color of the sky stays.
			() => undefined
		);
		return () => {
			active = false;
		};
	});
</script>

<canvas
	bind:this={canvas}
	class={own}
	aria-hidden="true"
	style:background={VIEW.LOOKS[place].sky}
	style:width="{w}px"
	style:height="{h}px"
></canvas>

<style>
	canvas {
		display: block;
	}
</style>
