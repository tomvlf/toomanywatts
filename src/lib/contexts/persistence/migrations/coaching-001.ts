// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * Generated training plans, each with a revision so a write from a stale copy is refused.
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('coaching.plan', { keyPath: 'id' });
}
