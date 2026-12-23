<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * A small decorative mark for a session's sport. The sport is always named in text beside
	 * it, so the glyph is hidden from assistive technology and never carries meaning alone.
	 */
	let { sport, size = 16 }: { sport: string; size?: number } = $props();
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
	{#if sport === 'ride'}
		<circle cx="5.5" cy="16.5" r="3.5" />
		<circle cx="18.5" cy="16.5" r="3.5" />
		<path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h-6.5M14 6h2.5L15 9" />
	{:else if sport === 'run'}
		<circle cx="14" cy="4.5" r="2" />
		<path d="M6 21l3.5-5.5 3 2.5 1.5-6M8 10.5l3-3 4 2 2.5 3.5M14 12l3.5 3.5 2.5-1" />
	{:else}
		<circle cx="12" cy="12" r="7" />
	{/if}
</svg>

<style>
	.glyph {
		flex: none;
		vertical-align: -0.15em;
	}
</style>
