import {
	openDB,
	type DBSchema,
	type IDBPDatabase,
	type IDBPTransaction,
	type StoreNames
} from 'idb';
import type { Workout } from '../../workouts/application/dto';
import {
	migrationsStore,
	snapshotsStore,
	type MigrationRecord,
	type Snapshot
} from '../domain/model';
import type { Clock, MigrationLog } from '../domain/ports';
import { ok } from '$lib/shared-kernel/types';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot } from './snapshot-data';

type Row = { key: string; value: { id: string } };
export interface Schema extends DBSchema {
	migrations: { key: string; value: string };
	'workouts.items': { key: string; value: Workout };
	'riding.sessions': Row;
	'coaching.plan': Row;
	'coaching.audit': Row;
	'analysis.recordings': Row;
	'outdoor.tracks': Row;
	'outdoor.routes': Row;
	'ai-chat.conversations': Row;
	'persistence.snapshots': { key: string; value: Snapshot };
	'persistence.migrations': { key: string; value: MigrationRecord };
	'devices.saved': Row;
}

const legacyVersion = 8;
type Migration = { version?: number; migrate(db: IDBPDatabase<Schema>): void };
const modules = import.meta.glob<Migration>('../migrations/*.ts', { eager: true });
const migrations = Object.keys(modules)
	.sort()
	.map((path) => ({
		name: path.slice(path.lastIndexOf('/') + 1),
		version: modules[path].version ?? legacyVersion,
		migrate: modules[path].migrate
	}));
export const VERSION = Math.max(...migrations.map((migration) => migration.version));
type Upgrade = IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>;
const databaseName = 'tmw';

async function upgrade(
	db: IDBPDatabase<Schema>,
	from: number,
	tx: Upgrade,
	clock: Clock,
	checkpoint?: { version: number; snapshot: Snapshot }
) {
	if (from > 0 && checkpoint?.version !== from) {
		throw new Error('Storage changed while preparing the migration snapshot. Try again.');
	}
	const hasLegacyLog = db.objectStoreNames.contains('migrations');
	const legacyNames = hasLegacyLog
		? (await tx.objectStore('migrations').getAll()).map((path) =>
				path.slice(path.lastIndexOf('/') + 1)
			)
		: [];
	const applied = new Set(legacyNames);
	const pending = migrations.filter(
		(migration) => migration.version > from && !applied.has(migration.name)
	);
	for (const { migrate } of pending) migrate(db);

	const log = tx.objectStore(migrationsStore);
	const appliedAt = new Date(clock.now()).toISOString();
	await Promise.all([
		...legacyNames.map((name) => log.add({ name, appliedAt: null })),
		...pending.map(({ name }) => log.add({ name, appliedAt })),
		...(checkpoint?.version === from
			? [addBoundedSnapshot(tx.objectStore(snapshotsStore), checkpoint.snapshot)]
			: [])
	]);
	if (hasLegacyLog) db.deleteObjectStore('migrations');
}

export async function openTrainingDB(clock: Clock = { now: Date.now }, capture = captureSnapshot) {
	const previous = (await globalThis.indexedDB.databases()).find(
		({ name }) => name === databaseName
	);
	let checkpoint: { version: number; snapshot: Snapshot } | undefined;
	if (previous?.version && previous.version < VERSION) {
		const db = await openDB<Schema>(databaseName);
		try {
			if (db.version < VERSION) {
				const at = new Date(clock.now()).toISOString();
				checkpoint = { version: db.version, snapshot: await capture(db, at, 'migration') };
			}
		} finally {
			db.close();
		}
	}
	let upgradeError: unknown;
	let connection: IDBPDatabase<Schema> | undefined;
	try {
		connection = await openDB<Schema>(databaseName, VERSION, {
			upgrade(db, from, _to, tx) {
				void upgrade(db, from, tx, clock, checkpoint).catch((error: unknown) => {
					upgradeError = error;
					try {
						tx.abort();
					} catch (failure) {
						if (!(failure instanceof DOMException && failure.name === 'InvalidStateError')) {
							console.error('Could not abort the storage migration.', failure);
						}
					}
				});
			},
			blocked() {
				console.error('Close other training tabs to upgrade storage.');
			},
			blocking() {
				connection?.close();
			}
		});
		return connection;
	} catch (error) {
		throw upgradeError ?? error;
	}
}

export function migrationLog(open = openTrainingDB): MigrationLog {
	return {
		async list() {
			try {
				return ok(await withTrainingDB((db) => db.getAll(migrationsStore), open));
			} catch (error) {
				return storageError('Reading the migration log', error);
			}
		}
	};
}

export async function withTrainingDB<T>(
	operation: (db: IDBPDatabase<Schema>) => Promise<T>,
	open = openTrainingDB
): Promise<T> {
	const db = await open();
	try {
		return await operation(db);
	} finally {
		db.close();
	}
}
