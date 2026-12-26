<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SportId } from '$lib/shared-kernel/sports';

	/** A sport's line icon; a sport without one shows its label. Decoration: the name is elsewhere. */
	let { sport, label, size = 22 }: { sport: SportId; label: string; size?: number } = $props();
</script>

{#if sport === 'ride' || sport === 'run'}
	<svg
		viewBox="0 0 24 24"
		width={size}
		height={size}
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		{#if sport === 'ride'}
			<circle cx="5.5" cy="16.5" r="3.5" /><circle cx="18.5" cy="16.5" r="3.5" /><path
				d="M5.5 16.5 9 9.5h6.7L12 16.5H5.5M12 16.5 8 6M6 6h4M18.5 16.5 14.5 5.5H17"
			/>
		{:else}
			<circle cx="14.5" cy="4.5" r="1.8" /><path
				d="M8 9.5 12 8l3 2.5 3 .5M12 8l-1.5 5.5 3.5 2.5-1 5M10.5 13.5 9 17l-4 .5"
			/>
		{/if}
	</svg>
{:else}
	{label}
{/if}
