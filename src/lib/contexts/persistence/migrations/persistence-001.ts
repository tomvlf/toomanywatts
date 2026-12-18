// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * Recovery snapshots: compressed copies of the training data, taken before an upgrade
 * and on request, so a failed migration or a bad restore can be undone.
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('persistence.snapshots', { keyPath: 'id' });
}
