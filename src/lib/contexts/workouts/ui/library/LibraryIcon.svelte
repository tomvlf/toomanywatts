<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The small line drawings on the buttons of the library.
-->
<script lang="ts" module>
	import { sportIconPath } from '$lib/ui/sport-icon';
	/** The prototype's icons as path data, on a 24 px grid. */
	const ICONS = {
		ride: {
			d: 'M9 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM22 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5.5 16.5 9 9.5h6.7L12 16.5H5.5M12 16.5 8 6M6 6h4M18.5 16.5 14.5 5.5H17'
		},
		run: {
			d: 'M16.3 4.5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0zM8 9.5 12 8l3 2.5 3 .5M12 8l-1.5 5.5 3.5 2.5-1 5M10.5 13.5 9 17l-4 .5'
		},
		swim: { d: sportIconPath('swim') },
		row: { d: sportIconPath('row') },
		mark: { d: 'M6 4h12v16.5l-6-4.5-6 4.5z' },
		plus: { d: 'M12 5v14M5 12h14', width: 2.4 },
		close: { d: 'M6 6l12 12M18 6 6 18', width: 2.4 },
		search: { d: 'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l5 5', width: 2.4 },
		mix: {
			d: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.6 0 2.7-1 3.6-2.4M13.5 9.3C14.4 8 15.4 7 17 7h3M17.5 4 20.5 7l-3 3M17.5 14l3 3-3 3'
		},
		play: { d: 'M7 4.5v15l12-7.5z', solid: true }
	} as const;
	/** The names of the icons. */
	export type LibraryIconName = keyof typeof ICONS;
	/** The icon of a sport; a new sport without its own drawing shows none. */
	export const sportIcon = (id: string): LibraryIconName | null =>
		id === 'ride' || id === 'run' || id === 'swim' || id === 'row' ? id : null;
</script>

<script lang="ts">
	/** Which icon, and how large in pixels. */
	let { name, size = 22 }: { name: LibraryIconName; size?: number } = $props();
	/** The drawing of the chosen icon. */
	const icon = $derived<{ d: string; width?: number; solid?: boolean }>(ICONS[name]);
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill={icon.solid ? 'currentColor' : 'none'}
	stroke={icon.solid ? 'none' : 'currentColor'}
	stroke-width={icon.width ?? 2}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={icon.d} />
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
