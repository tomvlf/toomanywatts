// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 15;

/** Cached heat cells, one live entry per sport and resolution, superseded on input change. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.heatmap', { keyPath: 'id' });
}
