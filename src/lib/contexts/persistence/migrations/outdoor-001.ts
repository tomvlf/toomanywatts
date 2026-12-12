// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('outdoor.tracks', { keyPath: 'id' });
	db.createObjectStore('outdoor.routes', { keyPath: 'id' });
}
