// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 32;
/** Only a new empty store: no existing row changes, so no recovery checkpoint is needed. */
export const additive = true;

/**
 * What the heatmap page opens with: one overview per sport, its roads by month. Derived from
 * the tracks and rebuilt in the background, so it stays on this device, outside backups.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.heatmapMaps', { keyPath: 'id' });
}
