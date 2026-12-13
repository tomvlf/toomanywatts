// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';
import { splitRecording } from '../domain/samples';

export const version = 18;

/**
 * Move per-second samples out of the recording rows into `analysis.samples`, so lists of
 * recordings (Progress, Coaching, import duplicate checks) read summaries only. One pass
 * during the upgrade; the pre-upgrade checkpoint already holds a full copy.
 */
export async function migrate(
	db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	db.createObjectStore('analysis.samples', { keyPath: 'id' });
	const samples = tx.objectStore('analysis.samples');
	let cursor = await tx.objectStore('analysis.recordings').openCursor();
	while (cursor) {
		const split = splitRecording(cursor.value);
		if (split.samples) await samples.put(split.samples as Schema['analysis.samples']['value']);
		if ('samples' in cursor.value) await cursor.update(split.recording);
		cursor = await cursor.continue();
	}
}
