// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 35;
/** Removes only rows derived from the stored tracks, so no checkpoint is needed. */
export const derivedOnly = true;

/**
 * Recurring road segments were computed and stored for every ride, but no page ever showed
 * them. Climbs keep their own groups and are not touched.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.deleteObjectStore('analysis.segments');
}
