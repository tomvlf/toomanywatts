<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { LibraryWorkoutDto } from '../../application/dto';
	import { outlinePaths } from '../viz/outline';

	/** The workout's steps as a small drawing. Decorative: the text beside it names the effort. */
	let {
		item,
		width,
		height,
		gap = 0
	}: { item: LibraryWorkoutDto; width: number; height: number; gap?: number } = $props();

	const paths = $derived(outlinePaths(item, width, height, gap));
</script>

{#if paths.length}
	<svg viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true">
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
