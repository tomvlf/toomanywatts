<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The round rider badge of the Time machine: today white with dark ink, the other day ink with
	// white. An SVG group, so it stands on any picture; colors are the fixed --time-* tokens.
	import type { SportId } from '$lib/shared-kernel/sports';
	import SportIcon from '$lib/ui/SportIcon.svelte';

	let {
		who,
		sport,
		x = 0,
		y = 0,
		r
	}: {
		/** Today is white, the other day ink. */
		who: 'now' | 'then';
		/** The sport; it decides the icon. */
		sport: SportId;
		/** Pixels from the left. */
		x?: number;
		/** Pixels from the top. */
		y?: number;
		/** The badge's radius. */
		r: number;
	} = $props();
</script>

<g class="badge {who}" transform="translate({x} {y})">
	<circle class="ring" r={r + 2.5} />
	<circle class="face" {r} />
	<g transform="translate({-r * 0.7} {-r * 0.7})">
		<SportIcon {sport} label="" size={r * 1.4} decorative />
	</g>
</g>

<style>
	.ring {
		fill: var(--time-ink);
	}
	.face {
		fill: var(--poster-paper);
	}
	.now {
		color: var(--time-ink);
	}
	.then .ring {
		fill: var(--poster-paper);
	}
	.then .face {
		fill: var(--time-ink);
	}
	.then {
		color: var(--poster-paper);
	}
</style>
