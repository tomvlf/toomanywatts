<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { EffortBlock } from '$lib/shared-kernel/effort';
	import { effortPaths } from './shape';

	/** A workout as a small drawing that fills its box. The text beside it names the effort. */
	let {
		blocks,
		width = 300,
		height = 56,
		gap = 0,
		label
	}: {
		/** The steps of the workout. */
		blocks: readonly EffortBlock[];
		/** The drawing's own proportions, near those of its box. */
		width?: number;
		/** The height, in the drawing's own units. */
		height?: number;
		/** Space between two steps. */
		gap?: number;
		/** Names the drawing; without it the drawing is decoration. */
		label?: string;
	} = $props();

	/** The steps as shapes, one per colour. */
	const paths = $derived(effortPaths(blocks, width, height, gap));
</script>

{#if paths.length}
	<svg
		viewBox="0 0 {width} {height}"
		preserveAspectRatio="none"
		role={label ? 'img' : undefined}
		aria-label={label}
		aria-hidden={label ? undefined : 'true'}
	>
		{#each paths as { fill, d } (fill)}
			<path {d} {fill} />
		{/each}
	</svg>
{/if}

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
