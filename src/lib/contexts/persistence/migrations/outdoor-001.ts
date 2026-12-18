// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * GPS tracks recorded on rides and runs, and routes imported from GPX.
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('outdoor.tracks', { keyPath: 'id' });
	db.createObjectStore('outdoor.routes', { keyPath: 'id' });
}
