// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 11;

/**
 * Index plans by generation time, so the newest plan is one cursor step from the end
 * (`getLatest`) instead of a read of every plan. No row changes.
 */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('coaching.plan').createIndex('generatedAt', 'generatedAt');
}
