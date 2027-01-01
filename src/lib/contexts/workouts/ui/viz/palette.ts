// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names and colors of the training zones.
 */

import { zoneFill } from '$lib/ui/effort/shape';
import type { Zone } from '../../application/queries/workout-profile';
import { messages } from '../messages';

/** One step's color as CSS, the same as in every other drawing of the workout. */
export const segmentFill = (segment: Readonly<{ zone: Zone | null }>) => zoneFill(segment.zone);

/** A zone's name, so colour is never the only cue; null when the step has no zone. */
export const zoneName = (zone: Zone | null) => (zone === null ? null : messages().zones[zone]);
