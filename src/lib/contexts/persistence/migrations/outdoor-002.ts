// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 19;
/** Only an index on stored tracks; no existing row changes. */
export const additive = true;

/**
 * Index each saved track by its import identity, so duplicate checks read index keys
 * instead of every track's encoded points. Rows without a start time are not indexed
 * and never had an import identity.
 */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('outdoor.tracks').createIndex('identity', ['startedAt', 'sport']);
}
