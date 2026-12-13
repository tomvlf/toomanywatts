// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 14;

/** Terrain analysis rows: detected climbs per track and recurring matched segments. */
export function migrate(db: IDBPDatabase<Schema>) {
	const climbs = db.createObjectStore('analysis.climbs', { keyPath: 'id' });
	climbs.createIndex('trackId', 'trackId');
	db.createObjectStore('analysis.segments', { keyPath: 'id' });
}
