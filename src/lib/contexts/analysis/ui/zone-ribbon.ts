// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out how wide each training zone is in a coloured ribbon. No page uses it at the moment.
 */

import type { ZoneSet } from '../application/dto';

/** Each zone's share of the ribbon, in percent, in zone order. */
export type RibbonSegment = Readonly<{ id: string; name: string; share: number }>;

/** No segment drawn narrower than this, so every zone keeps a visible, labelled swatch. */
const MIN_SHARE = 7;

/**
 * Lay a zone set out on one axis from 50% to 150% of threshold intensity, so open-ended
 * first and last zones get a bounded width. Pace is laid out as speed (the inverse of
 * seconds per km), so faster zones sit to the right as they do for power and heart rate.
 * Widths are proportional to each zone's span on that axis, with a floor so narrow zones
 * stay readable; they add up to 100.
 */
export function ribbonSegments(set: ZoneSet, pace: boolean): RibbonSegment[] {
	/** How hard a value is compared with the threshold; for a pace, a lower number is harder. */
	const intensity = (value: number) => (pace ? set.threshold / value : value / set.threshold);
	const [floor, ceiling] = [0.5, 1.5];
	/** Keeps a value within the ribbon. */
	const clamp = (value: number) => Math.min(ceiling, Math.max(floor, value));
	const spans = set.zones.map((zone) => {
		// For pace `low` is the slowest end; as intensity it is the lower one either way.
		const from = zone.low === null ? floor : clamp(intensity(zone.low));
		const to = zone.high === null ? ceiling : clamp(intensity(zone.high));
		return Math.max(0, to - from);
	});
	const total = spans.reduce((sum, span) => sum + span, 0) || 1;
	const raw = spans.map((span) => Math.max(MIN_SHARE, (span / total) * 100));
	const scale = 100 / raw.reduce((sum, share) => sum + share, 0);
	return set.zones.map((zone, index) => ({
		id: zone.id,
		name: zone.name,
		share: Math.round(raw[index]! * scale * 10) / 10
	}));
}
