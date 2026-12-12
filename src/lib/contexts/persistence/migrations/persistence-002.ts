// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import { migrationsStore } from '../domain/model';
import type { Schema } from '../infrastructure/db';

export const version = 9;
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore(migrationsStore, { keyPath: 'name' });
}
