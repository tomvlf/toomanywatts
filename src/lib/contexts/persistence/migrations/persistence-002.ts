// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import { migrationsStore } from '../domain/model';
import type { Schema } from '../infrastructure/db';

export const version = 9;
/**
 * The migration log, one row per applied migration file. The runner in
 * `infrastructure/db.ts` reads it to skip files already applied and replaces the older
 * unversioned `migrations` store.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore(migrationsStore, { keyPath: 'name' });
}
