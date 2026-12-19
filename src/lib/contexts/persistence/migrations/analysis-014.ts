// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 29;
/** Only a new empty store: no existing row changes, so no recovery checkpoint is needed. */
export const additive = true;

/** Overnight readings (resting HR, HRV, sleep) per local day from a connected service; backed up. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.morning', { keyPath: 'id' });
}
