// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 37;
/** Only a new empty store: no existing row changes, so no checkpoint is needed. */
export const additive = true;

/** The climbs the athlete wants to ride, by catalog climb ID. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.wishes', { keyPath: 'id' });
}
