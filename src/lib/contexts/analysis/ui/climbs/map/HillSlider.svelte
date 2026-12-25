<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { formatNumber } from '$lib/shared-kernel/format';
	import { km } from '../palette';
	import { gradesOf, hillShapes, outlineOf } from './hill';

	/** The hill, and the grade, distance and height at one point of it. */
	let { heights, lengthM }: { heights: Int16Array; lengthM: number } = $props();

	const [WIDTH, HEIGHT, BASE] = [600, 170, 24];
	const shapes = $derived(hillShapes(heights, lengthM, WIDTH, HEIGHT, BASE));
	const grades = $derived(gradesOf(heights, lengthM));
	const outline = $derived(outlineOf(heights, WIDTH, HEIGHT, BASE));
	/** It opens on the steepest part. */
	let at = $state(untrack(() => grades.indexOf(Math.max(...grades))));
	const last = $derived(grades.length - 1);
	const share = $derived((at + 0.5) / grades.length);
	const grade = $derived(`${Math.round(grades[at])}%`);
	const where = $derived(km(share * lengthM));
	const high = $derived(`${formatNumber(Math.round(heights[at] / 10))} m`);

	const go = (to: number) => (at = Math.min(last, Math.max(0, Math.round(to))));
	function point(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		go(((event.clientX - left) / width) * grades.length - 0.5);
	}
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
	aria-label="Along the climb"
	aria-valuemin="0"
	aria-valuemax={last}
	aria-valuenow={at}
	aria-valuetext="{where}, {grade}, {high} high"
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
<p class="read" aria-hidden="true"><b>{grade}</b><span>at {where}</span><span>{high} high</span></p>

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
