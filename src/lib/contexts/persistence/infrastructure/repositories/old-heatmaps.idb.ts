// SPDX-License-Identifier: Apache-2.0
/**
 * @file Clears what older versions of the heatmap left behind.
 */

import { ok } from '$lib/shared-kernel/types';
import type { HeatmapOverviewRepository } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** The heat cells and the line index of earlier versions. */
const stores = ['analysis.heatmap', 'analysis.heatmapLines'] as const;

/**
 * Heatmap data that nothing reads any more, derived from the tracks. The stores stay until a
 * migration removes them, so all that is left to do is empty them.
 */
export function oldHeatmaps(): Pick<HeatmapOverviewRepository, 'clear'> {
	return {
		/** Empties the stores of the previous heatmap. */
		async clear() {
			try {
				// Looked at first: they are nearly always empty, and a write waits for its turn.
				const counts = await withTrainingDB((db) =>
					Promise.all(stores.map((store) => db.count(store)))
				);
				if (counts.some((rows) => rows > 0))
					await withStorageWrite(() =>
						withTrainingDB((db) => Promise.all(stores.map((store) => db.clear(store))))
					);
				return ok(undefined);
			} catch (error) {
				return storageError('Clearing the old heatmap data', error);
			}
		}
	};
}
