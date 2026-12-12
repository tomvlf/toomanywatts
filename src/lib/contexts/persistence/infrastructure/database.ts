import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DatabasePort, RecordStorePort } from '../domain/ports';
import type { Workout } from '../../workouts/application/dto';
type Row = { key: string; value: { id: string } };
export interface Schema extends DBSchema {
	migrations: { key: string; value: string };
	'workouts.items': { key: string; value: Workout };
	'riding.sessions': Row;
	'coaching.plan': Row;
	'analysis.recordings': Row;
	'outdoor.tracks': Row;
	'outdoor.routes': Row;
	'ai-chat.conversations': Row;
	'persistence.snapshots': Row;
	'devices.saved': Row;
}
const migrations = import.meta.glob<{ migrate(db: IDBPDatabase<Schema>): void }>(
	'../migrations/*.ts',
	{ eager: true }
);
export function openTrainingDB() {
	const names = Object.keys(migrations).sort();
	return openDB<Schema>('tmw', names.length, {
		upgrade(db, old, _next, tx) {
			if (!old) db.createObjectStore('migrations');
			const log = tx.objectStore('migrations');
			for (const name of names) {
				const request = log.get(name);
				void request
					.then((applied) => {
						if (!applied) {
							migrations[name].migrate(db);
							return log.add(name, name);
						}
					})
					.catch((error) => {
						console.error('Migration failed', name, error);
						tx.abort();
					});
			}
		},
		blocked() {
			console.error('Close other training tabs to upgrade storage.');
		}
	});
}
export function workoutStore(): DatabasePort<Workout> {
	const key = 'workouts.items';
	let connection: ReturnType<typeof openTrainingDB> | undefined;
	const db = () => (connection ??= openTrainingDB());
	return {
		async appendMissing(rows) {
			const tx = (await db()).transaction(key, 'readwrite');
			await Promise.all([
				tx.done,
				...rows.map(async (row) => {
					if ((await tx.store.getKey(row.id)) === undefined) await tx.store.add(row);
				})
			]);
		},
		async list() {
			return (await db()).getAll(key);
		},
		async get(id) {
			return (await db()).get(key, id);
		}
	};
}
export function recordStore<T extends { id: string }>(key: 'devices.saved'): RecordStorePort<T> {
	let connection: ReturnType<typeof openTrainingDB> | undefined;
	const db = () => (connection ??= openTrainingDB());
	return {
		async putAll(rows) {
			const tx = (await db()).transaction(key, 'readwrite');
			await Promise.all([tx.done, ...rows.map((row) => tx.store.put(row))]);
		},
		async remove(id) {
			await (await db()).delete(key, id);
		},
		async list() {
			return (await db()).getAll(key) as Promise<T[]>;
		},
		async get(id) {
			return (await db()).get(key, id) as Promise<T | undefined>;
		}
	};
}
