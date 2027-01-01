<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One icon of the Settings page.
-->
<script lang="ts" module>
	/** The drawing of each icon: a line that moves from point to point. */
	const PATHS = {
		add: 'M12 5v14M5 12h14',
		ai: 'M4 5h16v11H11l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',
		analysis: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
		app: 'M7 2.5h10v19H7zM11 18.5h2',
		backup: 'M12 21V9M7.5 13.5L12 9l4.5 4.5M4 7V3h16v4',
		bike: 'M5.5 13a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM18.5 13a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM5.5 17L9 8.5h7L12 17H5.5M12 17L8 5.7M6.2 5.7h3.6M18.5 17L15 5h3',
		climbs: 'M2 20l7-12 4 6 3-4 6 10z',
		colors:
			'M12 3a9 9 0 1 0 0 18c2 0 2-1.5 1.5-2.5-.6-1.3.2-2.5 1.7-2.5H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 12h.01M10 7.5h.01M15 7.5h.01',
		doubles: 'M4 4h11v11H4zM9 15v5h11V9h-5',
		erase: 'M4 7h16M9 7V4h6v3M6.5 7l1 14h9l1-14M10 11v6M14 11v6',
		heart: 'M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5c0 3-2 6.5-9 11.5z',
		import: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 17v4h16v-4',
		intervals: 'M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5',
		language:
			'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
		licenses: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
		permissions: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
		power: 'M13 2L4 14h7l-1 8 9-12h-7z',
		sensor: 'M7 7l10 10-5 4V3l5 4L7 17',
		snapshots: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3.5 2',
		storage:
			'M12 3c4.5 0 8 1.3 8 3s-3.5 3-8 3-8-1.3-8-3 3.5-3 8-3zM4 6v12c0 1.7 3.5 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.5 3 8 3s8-1.3 8-3',
		tiles: 'M9 4L3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20'
	};
	/** The icons of the Settings map. */
	export type SettingIconName = keyof typeof PATHS;
</script>

<script lang="ts">
	/** A 24 px stroke icon in the style of the navigation; decorative, the text names it. */
	let { name }: { name: SettingIconName } = $props();
</script>

<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
	<path d={PATHS[name]} />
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
