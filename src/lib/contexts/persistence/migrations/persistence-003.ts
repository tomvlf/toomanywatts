// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 12;
/**
 * Backfill `sport: 'ride'` on rows saved before running became a sport. Rows that already
 * name a sport are untouched. Stores that do not exist yet are skipped: on a fresh install
 * the riding and workouts stores are created later in filename order, empty.
 */
export async function migrate(
	db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	for (const name of [
		'riding.sessions',
		'analysis.recordings',
		'outdoor.tracks',
		'workouts.items'
	] as const) {
		// On fresh installs the riding and workouts stores are created later in filename order.
		if (!db.objectStoreNames.contains(name)) continue;
		let cursor = await tx.objectStore(name).openCursor();
		while (cursor) {
			if (cursor.value.sport === undefined) await cursor.update({ ...cursor.value, sport: 'ride' });
			cursor = await cursor.continue();
		}
	}
}
