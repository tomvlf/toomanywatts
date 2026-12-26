<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One icon of the ride screen.
-->
<script lang="ts">
	import { ICONS, type IconName, type IconShape } from './icon';

	/** One cockpit icon, drawn from its path data; always hidden from screen readers. */
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
	/** The parts of the chosen drawing. */
	const shapes = $derived<readonly IconShape[]>(ICONS[name]);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	{#each shapes as shape, i (i)}
		{#if 'circle' in shape}
			<circle cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
		{:else}
			<path
				d={shape.d}
				fill={shape.fill ? 'currentColor' : 'none'}
				stroke-width={shape.width ?? 2}
			/>
		{/if}
	{/each}
</svg>
