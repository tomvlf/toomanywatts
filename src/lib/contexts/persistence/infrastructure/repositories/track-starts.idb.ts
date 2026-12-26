// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "when did each GPS track start?" without reading the tracks.
 */

import { ok } from '$lib/shared-kernel/types';
import type { TrackStartReader } from '../../../outdoor/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';

/**
 * Track start times for Outdoor's TrackStartReader, from the `identity` index keys
 * (`outdoor-002`) through a key cursor: no row is read, so no track is decoded.
 */
export function trackStartReader(): TrackStartReader {
	return {
		/** When each track started. */
		async starts() {
			try {
				return await withTrainingDB(async (db) => {
					const starts = new Map<string, number>();
					let cursor = await db
						.transaction('outdoor.tracks')
						.store.index('identity')
						.openKeyCursor();
					while (cursor) {
						const [startedAt] = cursor.key;
						if (Number.isFinite(startedAt) && startedAt > 0)
							starts.set(cursor.primaryKey, startedAt);
						cursor = await cursor.continue();
					}
					return ok(starts);
				});
			} catch (error) {
				return storageError('Reading the track start times', error);
			}
		}
	};
}
