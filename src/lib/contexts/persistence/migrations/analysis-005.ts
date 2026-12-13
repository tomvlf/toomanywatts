// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 16;

/** Dated threshold calibrations entered in Settings, one row per sport and UTC date. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.thresholds', { keyPath: 'id' });
}
