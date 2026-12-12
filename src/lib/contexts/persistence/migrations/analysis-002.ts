// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 13;

/** Athlete inputs that let Coaching guardrails run: daily wellness and declared recording coverage. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.wellness', { keyPath: 'id' });
	db.createObjectStore('analysis.coverage', { keyPath: 'id' });
}
