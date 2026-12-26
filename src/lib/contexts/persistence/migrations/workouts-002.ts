// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 36;
/** Only a new empty store: no existing row changes, so no checkpoint is needed. */
export const additive = true;

/**
 * The workouts saved for later. They lived in the local storage, which no backup holds; the app
 * moves that list here the first time it starts (`composition/saved-workouts.ts`).
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('workouts.saved', { keyPath: 'id' });
}
