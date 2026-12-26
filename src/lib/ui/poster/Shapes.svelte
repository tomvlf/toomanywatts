<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Draws a list of shapes.
-->
<script lang="ts">
	import { paint, type Shape } from './shapes';

	/** Poster shapes inside an svg, painted with their tokens. */
	let { shapes }: { shapes: readonly Shape[] } = $props();
</script>

{#each shapes as shape, index (index)}
	<path
		d={shape.d}
		fill={paint(shape.fill)}
		stroke={shape.stroke ? paint(shape.stroke) : undefined}
		stroke-width={shape.width}
		stroke-dasharray={shape.dash}
		stroke-linecap={shape.stroke ? 'round' : undefined}
		stroke-linejoin={shape.stroke ? 'round' : undefined}
		transform={shape.transform}
	/>
{/each}
