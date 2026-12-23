// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import { snapshotsStore } from '../domain/model';
import type { Schema } from '../infrastructure/db';

export const version = 30;
export const additive = true;
/**
 * Index recovery copies by their ISO timestamp, so retention can walk newest-first by key
 * without deserializing every stored gzip blob inside the version-change transaction.
 */
export function migrate(
	db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	if (!db.objectStoreNames.contains(snapshotsStore)) return;
	const store = tx.objectStore(snapshotsStore);
	if (!store.indexNames.contains('at')) store.createIndex('at', 'at');
}
