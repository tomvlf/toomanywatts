// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 23;
/** Only an index on stored sessions; no existing row changes. */
export const additive = true;

/**
 * Index ride sessions by the workout they ran, so an activity page lists earlier rides of
 * the same workout without reading every session. Sessions without a workout stay out of
 * the index; nothing is rewritten.
 */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('riding.sessions').createIndex('workoutId', 'workout.workoutId');
}
