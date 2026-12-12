// SPDX-License-Identifier: Apache-2.0
import type { TrackRepository } from '../../domain/ports';

/** List the locally stored tracks, newest decisions left to the calling query. */
export const ListTracks = (tracks: TrackRepository) => () => tracks.list();
