// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads one GPS track.
 */

import type { TrackRepository } from '../../domain/ports';

/** Look up one stored track; a missing ID stays undefined instead of a fake record. */
export const GetTrack = (tracks: TrackRepository) => (id: string) => tracks.get(id);
