// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 39;
/** Only a new empty store: no existing row changes, so no checkpoint is needed. */
export const additive = true;

/** The activities the athlete deleted, by start and sport, so a sync leaves them away. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.deleted', { keyPath: 'id' });
}
