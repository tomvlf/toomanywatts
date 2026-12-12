// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 12;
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
