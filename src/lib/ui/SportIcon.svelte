<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- @component One accessible sport icon, decorative when its label is empty. -->
<script lang="ts">
	import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
	import { sportIconPath } from './sport-icon';

	let {
		sport,
		kind = null,
		label = '',
		size = 22,
		decorative = false
	}: {
		sport: string;
		kind?: ActivityKind | null;
		label?: string;
		size?: number;
		decorative?: boolean;
	} = $props();
	const path = $derived(sportIconPath(sport, kind));
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	role={decorative ? undefined : 'img'}
	aria-label={decorative ? undefined : label}
	aria-hidden={decorative ? 'true' : undefined}
	focusable="false"
>
	{#if !decorative}<title>{label}</title>{/if}
	<path d={path} />
</svg>

<style>
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
		vertical-align: -0.3em;
	}
</style>
