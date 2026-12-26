// SPDX-License-Identifier: Apache-2.0
/**
 * @file Counts how long the heart was in each training zone.
 */

import type { Observation } from '../model';

/** Inclusive bounds in bpm; null is open-ended (domain/zones.ts). */
export type HeartBounds = Readonly<{ low: number | null; high: number | null }>;

/**
 * Seconds with a heart rate reading in each zone, or null when nothing was read. Readings are
 * rounded to whole beats first, because the zone bounds are whole beats without gaps. Each
 * second counts once, as the power zones do.
 */
export function heartZoneSeconds(
	samples: readonly Observation[],
	zones: readonly HeartBounds[]
): number[] | null {
	const seconds = zones.map(() => 0);
	let lastAt = -Infinity;
	let any = false;
	for (const { at, hr } of samples) {
		if (at - lastAt < 1000) continue;
		lastAt = at;
		if (hr === null) continue;
		const beats = Math.round(hr);
		const zone = zones.findIndex(({ high }) => high === null || beats <= high);
		if (zone < 0) continue;
		seconds[zone]++;
		any = true;
	}
	return any ? seconds : null;
}
