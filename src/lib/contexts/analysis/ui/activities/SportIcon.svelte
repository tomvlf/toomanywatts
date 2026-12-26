<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ActivityKind } from '$lib/shared-kernel/activity-kind';

	/**
	 * A sport's 24 px stroke icon in the navigation's style, refined by its kind (mountain
	 * bike, gravel, indoor...). It stands alone, so it is an image named by `label`; a sport
	 * without its own drawing gets the activity pulse.
	 */
	let { sport, kind, label }: { sport: string; kind: ActivityKind | null; label: string } =
		$props();

	/** The lines of a bicycle. */
	const bike =
		'M2 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM15 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0z' +
		'M5.5 17L9 9.5h7.5L18.5 17M9 9.5l3.5 7.5H5.5M16.5 9.5L15 5.5h3M9 9.5l.3-3M8 6.5h3';
	/** The lines of a runner. */
	const runner =
		'M14 4.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM7 21l3.5-6 3 2.5V22' +
		'M10.5 15l1.5-6.5 3.5 3 3.5 1M12 8.5l-4 1-2.5 3.5';
	/** What each kind adds to the plain bicycle or runner. */
	const rideMarks: Partial<Record<ActivityKind, string>> = {
		mtb: 'M1.5 8.5l2.5-4 1.5 2 1.2-1.5 1.8 3.5',
		trail: 'M1.5 8.5l2.5-4 1.5 2 1.2-1.5 1.8 3.5',
		gravel: 'M2.5 23h.01M6.5 23h.01M10.5 23h.01M14.5 23h.01M18.5 23h.01M22 23h.01',
		ebike: 'M5 1.5L2.5 5.5h3L4 9.5',
		indoor: 'M5.5 17L3 23M5.5 17L8 23M1.5 23h8M15.5 23h6'
	};
	/** The same for a run. */
	const runMarks: Partial<Record<ActivityKind, string>> = {
		trail: 'M15.5 23l3.5-5 3.5 5',
		indoor: 'M2 23h17l2-8'
	};
	/** The lines for any other sport. */
	const pulse = 'M3 12h4l3-7 4 14 3-7h4';
	/** The lines to draw. */
	const path = $derived(
		sport === 'ride'
			? bike + ((kind && rideMarks[kind]) ?? '')
			: sport === 'run'
				? runner + ((kind && runMarks[kind]) ?? '')
				: pulse
	);
</script>

<svg viewBox="0 0 24 24" width="22" height="22" role="img" aria-label={label} focusable="false">
	<title>{label}</title>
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
