// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import { migrationsStore } from '../domain/model';
import type { Schema } from '../infrastructure/db';

// Renumbered from the duplicate 9 (coaching-002 keeps it): declared versions must be
// unique (tests/agentic/migration-versions.test.ts). The runner skips files already
// recorded in the migrations store by name, so applied devices never rerun this.
export const version = 31;
/** Only creates an empty store and touches no row, so no recovery checkpoint is needed. */
export const additive = true;
/**
 * The migration log, one row per applied migration file. The runner in
 * `infrastructure/db.ts` reads it to skip files already applied and replaces the older
 * unversioned `migrations` store.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore(migrationsStore, { keyPath: 'name' });
}
