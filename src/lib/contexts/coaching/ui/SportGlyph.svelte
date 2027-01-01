<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A small sport icon for compact Coach labels.
-->
<script lang="ts">
	import { sportIconPath } from '$lib/ui/sport-icon';
	let { sport, size = 16 }: { sport: string; size?: number } = $props();
	const path = $derived(sportIconPath(sport));
</script>

<svg
	class="glyph"
	viewBox="0 0 24 24"
	width={size}
	height={size}
	aria-hidden="true"
	focusable="false"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<path d={path} />
</svg>

<style>
	.glyph {
		flex: none;
		vertical-align: -0.15em;
	}
</style>
