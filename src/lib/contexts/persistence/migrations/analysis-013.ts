// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 28;
/** Only a new empty store: no existing row changes, so no recovery checkpoint is needed. */
export const additive = true;

/** Climbs the athlete named on this device ("Name this climb"); backed up and restored. */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.athleteClimbs', { keyPath: 'id' });
}
