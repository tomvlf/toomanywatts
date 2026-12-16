// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 25;

/**
 * Cached line heatmap indexes, one live entry per sport. Device-local: derived from the
 * tracks, rebuilt on demand, never backed up or restored. Erase clears it with the rest.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.heatmapLines', { keyPath: 'id' });
}
