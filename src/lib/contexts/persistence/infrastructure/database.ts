// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lends single drawers of the database to the parts of the app that own them.
 */

import type { DatabasePort, RecordStorePort } from '../domain/ports';
import type { Workout } from '../../workouts/application/dto';
import { withTrainingDB } from './db';
import { withStorageWrite } from './write-lock';
export { openTrainingDB, type Schema } from './db';

/** Bind the workout library to its store in the shared database. Storage failures reject. */
export function workoutStore(): DatabasePort<Workout> {
	const key = 'workouts.items';
	return {
		/** Seed distinct IDs in one transaction; existing local workouts always win. */
		appendMissing: (rows) =>
			withStorageWrite(() =>
				withTrainingDB(async (db) => {
					const tx = db.transaction(key, 'readwrite');
					// Request success alone does not guarantee the batch committed.
					await Promise.all([
						tx.done,
						...rows.map(async (row) => {
							if ((await tx.store.getKey(row.id)) === undefined) await tx.store.add(row);
						})
					]);
				})
			),
		/** Read the complete library in primary-key order. */
		list: () => withTrainingDB((db) => db.getAll(key)),
		/** Leave a missing ID as undefined so the caller can distinguish it from a read failure. */
		get: (id) => withTrainingDB((db) => db.get(key, id))
	};
}
/** Bind one record store to IndexedDB; the owning context supplies the row shape beyond its ID. */
export function recordStore<T extends { id: string }>(
	key:
		| 'devices.saved'
		| 'outdoor.tracks'
		| 'outdoor.routes'
		| 'ai-chat.conversations'
		| 'workouts.saved'
): RecordStorePort<T> {
	return {
		/** Commit device updates together, replacing rows that already have those IDs. */
		putAll: (rows) =>
			withStorageWrite(() =>
				withTrainingDB(async (db) => {
					const tx = db.transaction(key, 'readwrite');
					await Promise.all([tx.done, ...rows.map((row) => tx.store.put(row))]);
				})
			),
		/** Forget the stored preference even if another tab already removed it. */
		remove: (id) => withStorageWrite(() => withTrainingDB((db) => db.delete(key, id))),
		/** Return persisted device rows without querying hardware or requesting permissions. */
		list: () => withTrainingDB((db) => db.getAll(key) as Promise<T[]>),
		/** One page in primary-key order, each in its own read transaction. */
		listAfter: (after, limit) =>
			withTrainingDB(
				(db) =>
					db.getAll(
						key,
						after === null ? undefined : IDBKeyRange.lowerBound(after, true),
						limit
					) as Promise<T[]>
			),
		/** Look up one saved device, returning undefined when it is no longer remembered. */
		get: (id) => withTrainingDB((db) => db.get(key, id) as Promise<T | undefined>)
	};
}
