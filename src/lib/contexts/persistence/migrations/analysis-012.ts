// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 27;
/** Only an index on stored groups; no existing climb rows change. */
export const additive = true;

/** Find the climbs in only the groups a bridging ascent joins. */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('analysis.climbs').createIndex('groupId', 'groupId');
}
