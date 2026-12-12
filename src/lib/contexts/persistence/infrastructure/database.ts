import type { DatabasePort, RecordStorePort } from '../domain/ports';
import type { Workout } from '../../workouts/application/dto';
import { withTrainingDB } from './db';
import { withStorageWrite } from './write-lock';
export { openTrainingDB, type Schema } from './db';

export function workoutStore(): DatabasePort<Workout> {
	const key = 'workouts.items';
	return {
		appendMissing: (rows) =>
			withStorageWrite(() =>
				withTrainingDB(async (db) => {
					const tx = db.transaction(key, 'readwrite');
					await Promise.all([
						tx.done,
						...rows.map(async (row) => {
							if ((await tx.store.getKey(row.id)) === undefined) await tx.store.add(row);
						})
					]);
				})
			),
		list: () => withTrainingDB((db) => db.getAll(key)),
		get: (id) => withTrainingDB((db) => db.get(key, id))
	};
}
export function recordStore<T extends { id: string }>(key: 'devices.saved'): RecordStorePort<T> {
	return {
		putAll: (rows) =>
			withStorageWrite(() =>
				withTrainingDB(async (db) => {
					const tx = db.transaction(key, 'readwrite');
					await Promise.all([tx.done, ...rows.map((row) => tx.store.put(row))]);
				})
			),
		remove: (id) => withStorageWrite(() => withTrainingDB((db) => db.delete(key, id))),
		list: () => withTrainingDB((db) => db.getAll(key) as Promise<T[]>),
		get: (id) => withTrainingDB((db) => db.get(key, id) as Promise<T | undefined>)
	};
}
