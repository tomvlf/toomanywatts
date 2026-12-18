// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 10;

/**
 * Index the audit log by plan, so the coach overview reads one plan's history
 * (`listAudit`) instead of every entry. No row changes.
 */
export function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	tx.objectStore('coaching.audit').createIndex('planId', 'planId');
}
