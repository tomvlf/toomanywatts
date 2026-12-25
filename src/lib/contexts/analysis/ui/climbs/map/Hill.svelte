<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { AtlasClimb } from '../../../application/dto';
	import { hillShapes, roadShape } from './hill';

	/** A climb in small: the hill from the side, or its road from above when no height is known. */
	let {
		climb,
		width = 64,
		height = 40
	}: {
		climb: Pick<AtlasClimb, 'heights' | 'lengthM' | 'road' | 'rides'>;
		width?: number;
		height?: number;
	} = $props();

	const shapes = $derived(
		climb.heights ? hillShapes(climb.heights, climb.lengthM, width, height) : null
	);
	const road = $derived(shapes ? null : roadShape(climb.road, width, height, height / 7));
</script>

<svg
	viewBox="0 0 {width} {height}"
	{width}
	{height}
	preserveAspectRatio={shapes ? 'none' : 'xMidYMid meet'}
	class:ridden={climb.rides > 0}
	aria-hidden="true"
>
	{#if shapes}
		{#each shapes as { color, path }, i (i)}<path d={path} fill={color} />{/each}
	{:else if road}
		<path class="road" d={road.path} stroke-width={Math.min(5, height / 13)} />
		<circle cx={road.top[0]} cy={road.top[1]} r={Math.min(8, height / 11)} />
	{/if}
</svg>

<style>
	svg {
		display: block;
		flex: none;
		color: var(--color-climbs-open);
	}
	.ridden {
		color: var(--color-climbs-ridden);
	}
	.road {
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	circle {
		fill: currentColor;
	}
</style>
