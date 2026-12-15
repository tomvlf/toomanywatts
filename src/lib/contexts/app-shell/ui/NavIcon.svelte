<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { NavIcon } from './nav';

	/** Simple 24 px stroke icons; decorative, so the link text carries the name. */
	let { name }: { name: NavIcon | 'more' } = $props();
	const paths: Record<NavIcon | 'more', string> = {
		home: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
		train: 'M13 2L4 14h7l-1 8 9-12h-7z',
		library: 'M4 5h4v15H4zM10 5h4v15h-4zM16.5 5.5l3.8-1 3.2 14-3.8 1z',
		calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
		coach: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z',
		activities: 'M3 12h4l3-7 4 14 3-7h4',
		progress: 'M4 20V11M10 20V5M16 20v-6M3 20h18',
		athlete: 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4 21a8 8 0 0 1 16 0',
		climbs: 'M2 20l7-12 4 6 3-4 6 10z',
		heatmap: 'M3 7h18M3 12h18M3 17h18M7 3v18M12 3v18M17 3v18',
		settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
		privacy: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
		more: 'M4 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM10.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM17 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z'
	};
</script>

<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
	<path d={paths[name]} />
</svg>

<style>
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
