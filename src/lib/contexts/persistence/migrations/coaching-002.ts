// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 9;
/**
 * The coach audit log: one entry per generated plan, coach decision and session review,
 * so every coaching change can be traced back to its inputs.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('coaching.audit', { keyPath: 'id' });
}
