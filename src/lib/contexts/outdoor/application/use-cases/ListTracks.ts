// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the GPS tracks.
 */

import type { TrackRepository } from '../../domain/ports';

/** List the locally stored tracks, newest decisions left to the calling query. */
export const ListTracks = (tracks: TrackRepository) => () => tracks.list();
