<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { formatNumber } from '$lib/shared-kernel/format';
	import { km } from '../palette';
	import { gradesOf, hillShapes, outlineOf } from './hill';
	import { messages } from '../../messages';

	/** The slider's words. */
	const m = messages();

	/** The hill, and the grade, distance and height at one point of it. */
	let { heights, lengthM }: { heights: Int16Array; lengthM: number } = $props();

	/** The size of the drawing, and the height of the ground under the hill. */
	const [WIDTH, HEIGHT, BASE] = [600, 170, 24];
	/** The colored pieces of the hill. */
	const shapes = $derived(hillShapes(heights, lengthM, WIDTH, HEIGHT, BASE));
	/** How steep each piece is, in percent. */
	const grades = $derived(gradesOf(heights, lengthM));
	/** The line along the top of the hill. */
	const outline = $derived(outlineOf(heights, WIDTH, HEIGHT, BASE));
	/** It opens on the steepest part. */
	let at = $state(untrack(() => grades.indexOf(Math.max(...grades))));
	/** The number of the last piece. */
	const last = $derived(grades.length - 1);
	/** Which part of the climb the point is at, from 0 to 1. */
	const share = $derived((at + 0.5) / grades.length);
	/** How steep it is there. */
	const grade = $derived(`${Math.round(grades[at])}%`);
	/** How far along the climb it is. */
	const where = $derived(km(share * lengthM));
	/** How high it is there. */
	const high = $derived(`${formatNumber(Math.round(heights[at] / 10))} m`);

	/** Goes to a piece, and never past the ends. */
	const go = (to: number) => (at = Math.min(last, Math.max(0, Math.round(to))));
	/** Goes to the piece under the finger. */
	function point(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		go(((event.clientX - left) / width) * grades.length - 0.5);
	}
	/** Lets the keyboard move along the climb. */
	function key(event: KeyboardEvent) {
		const steps: Record<string, number> = {
			ArrowLeft: at - 1,
			ArrowDown: at - 1,
			ArrowRight: at + 1,
			ArrowUp: at + 1,
			PageDown: at - 10,
			PageUp: at + 10,
			Home: 0,
			End: last
		};
		if (!(event.key in steps)) return;
		event.preventDefault();
		go(steps[event.key]);
	}
</script>

<div
	class="hill"
	role="slider"
	tabindex="0"
	aria-label={m.along_the_climb}
	aria-valuemin="0"
	aria-valuemax={last}
	aria-valuenow={at}
	aria-valuetext={m.hill_valuetext(where, grade, high)}
	onpointerdown={(event) => {
		event.currentTarget.setPointerCapture(event.pointerId);
		point(event);
	}}
	onpointermove={(event) => event.buttons && point(event)}
	onkeydown={key}
>
	<svg viewBox="0 0 {WIDTH} {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
		{#each shapes as { color, path }, i (i)}<path d={path} fill={color} />{/each}
	</svg>
	<span class="pin" style:left="{share * 100}%" style:top="{(outline[at][1] / HEIGHT) * 100}%"
	></span>
</div>
<p class="read" aria-hidden="true">
	<b>{grade}</b><span>{m.at_where(where)}</span><span>{m.metres_high(high)}</span>
</p>

<style>
	.hill {
		position: relative;
		margin-top: 1rem;
		cursor: ew-resize;
		touch-action: pan-y;
	}
	svg {
		display: block;
		width: 100%;
		height: 170px;
		border-radius: 0 0 12px 12px;
	}
	.pin {
		position: absolute;
		bottom: 0;
		width: 3px;
		margin-left: -1.5px;
		background: var(--color-text);
		pointer-events: none;
	}
	.pin::before {
		content: '';
		position: absolute;
		top: -9px;
		left: 50%;
		box-sizing: border-box;
		width: 18px;
		height: 18px;
		border: 4px solid var(--color-surface);
		border-radius: 50%;
		background: var(--color-text);
		translate: -50% 0;
	}
	.read {
		display: flex;
		align-items: baseline;
		gap: 0.9rem;
		margin: 0.6rem 0 0;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	b {
		color: var(--color-text);
		font-size: 1.25rem;
	}
</style>
