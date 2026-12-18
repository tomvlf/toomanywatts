// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 22;
/** Only an index on stored sessions; no existing row changes. */
export const additive = true;

/**
 * Index ride sessions by their recording, so the activity page finds the workout a ride
 * followed by reading one row instead of every session with its per-second targets.
 * Every stored session has a recording ID; nothing is rewritten.
 */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('riding.sessions').createIndex('recordingId', 'recordingId');
}
