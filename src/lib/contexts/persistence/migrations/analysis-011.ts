// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 26;
/** Only a new empty store: no existing row changes, so no recovery checkpoint is needed. */
export const additive = true;

/** Device-backed named-climb attempts; catalog reruns replace rows by track. */
export function migrate(db: IDBPDatabase<Schema>) {
	const store = db.createObjectStore('analysis.namedAttempts', { keyPath: 'id' });
	store.createIndex('trackId', 'trackId');
	store.createIndex('namedClimbId', 'namedClimbId');
}
