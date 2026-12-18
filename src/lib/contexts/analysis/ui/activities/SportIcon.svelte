<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * A sport's 24 px stroke icon in the navigation's style. Decorative: the sport's name is
	 * always written beside it, so a sport without its own drawing gets the activity pulse.
	 */
	let { sport }: { sport: string } = $props();
	const paths: Record<string, string> = {
		ride:
			'M2 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM15 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0z' +
			'M5.5 17L9 9.5h7.5L18.5 17M9 9.5l3.5 7.5H5.5M16.5 9.5L15 5.5h3M8 6.5h3',
		run:
			'M14 4.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM7 21l3.5-6 3 2.5V22' +
			'M10.5 15l1.5-6.5 3.5 3 3.5 1M12 8.5l-4 1-2.5 3.5'
	};
	const pulse = 'M3 12h4l3-7 4 14 3-7h4';
</script>

<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
	<path d={paths[sport] ?? pulse} />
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
