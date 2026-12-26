// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names and colors of the training zones.
 */

import { zoneFill } from '$lib/ui/effort/shape';
import type { Zone } from '../../application/queries/workout-profile';

/** The zone names the workout page shows. */
export const zoneLabels: readonly (readonly [Zone, string])[] = [
	[1, 'Z1 recovery'],
	[2, 'Z2 endurance'],
	[3, 'Z3 tempo'],
	[4, 'Z4 threshold'],
	[5, 'Z5 VO2 max'],
	[6, 'Z6 anaerobic'],
	[7, 'Z7 max']
];

/** One step's color as CSS, the same as in every other drawing of the workout. */
export const segmentFill = (segment: Readonly<{ zone: Zone | null }>) => zoneFill(segment.zone);

/** A zone's name, so colour is never the only cue; null when the step has no zone. */
export const zoneName = (zone: Zone | null) => (zone === null ? null : zoneLabels[zone - 1]![1]);
