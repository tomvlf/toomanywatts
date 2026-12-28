<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Puts a drawing of `src/lib/ui/art` on the page. It is the only place where text becomes a picture:
the text comes from our own drawings, never from the athlete, a file or the internet.
-->
<script lang="ts">
	let {
		art,
		box,
		label = '',
		fit = 'xMidYMid meet',
		move,
		class: place = ''
	}: {
		/** The drawing, as text from one of the functions in this folder. */
		art: string;
		/** The left, top, width and height that the drawing was made for. */
		box: readonly [x: number, y: number, w: number, h: number];
		/** What the picture shows, in words; empty for decoration. */
		label?: string;
		/** How the drawing fills another shape. */
		fit?: string;
		/** Moves the drawing without drawing it again, such as "translate(20 40)". */
		move?: string;
		/** The class that places it. */
		class?: string;
	} = $props();
</script>

<svg
	viewBox={box.join(' ')}
	preserveAspectRatio={fit}
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
	class="drawing {place}"
>
	<g transform={move}>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own drawings only: tests/agentic/drawings.test.ts -->
		{@html art}
	</g>
</svg>

<style>
	.drawing {
		display: block;
		pointer-events: none;
	}
</style>
