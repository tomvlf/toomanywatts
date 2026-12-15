// SPDX-License-Identifier: Apache-2.0
import {
	openDB,
	type DBSchema,
	type IDBPDatabase,
	type IDBPTransaction,
	type StoreNames
} from 'idb';
import type { Workout } from '../../workouts/application/dto';
import type { PlanDto, AuditEntry } from '../../coaching/application/dto';
import type { ChatRepository } from '../../ai-chat/domain/ports';
import type {
	RecordingCoverageRepository,
	RecordingRepository,
	ThresholdHistoryRepository,
	WellnessRepository
} from '../../analysis/domain/ports';
import type { StoredClimb, StoredSegment } from '../../analysis/domain/ports';
import type { AnalysisJob, RecordingSamples, StoredHeatmap } from '../../analysis/domain/ports';
import type { StoredRoute, StoredTrack } from '../../outdoor/domain/ports';
import type { TrackPoint } from '../../outdoor/application/dto';
import type { Observation } from '../../analysis/application/dto';
import type { RideCheckpoint } from '../../riding/domain/ports';
import {
	migrationsStore,
	snapshotsStore,
	type MigrationRecord,
	type Snapshot
} from '../domain/model';
import type { Clock, MigrationLog } from '../domain/ports';
import { ok } from '$lib/shared-kernel/types';
import { abortTransaction, storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot } from './snapshot-data';
import type { Reader } from '$lib/shared-kernel/types';

type Row<T extends { id: string } = { id: string }> = { key: string; value: T };
// Derive foreign row shapes from public readers rather than duplicating their domain models.
type RepositoryRow<T extends Reader<{ id: string }>> = Row<Awaited<ReturnType<T['list']>>[number]>;
/** Typed view of the shared database, including the old log needed only during upgrade. */
export interface Schema extends DBSchema {
	migrations: { key: string; value: string };
	'workouts.items': Row<Workout>;
	'riding.sessions': Row<{ id: string; sport?: string; recordingId?: string }> & {
		indexes: { recordingId: string; workoutId: string };
	};
	/** Slices of rides still recording; local only, never backed up. */
	'riding.checkpoints': Row<RideCheckpoint<Observation, TrackPoint>>;
	'coaching.plan': {
		key: string;
		value: PlanDto;
		indexes: { generatedAt: number };
	};
	'coaching.audit': {
		key: string;
		value: AuditEntry;
		indexes: { planId: string };
	};
	'analysis.recordings': RepositoryRow<RecordingRepository>;
	'analysis.wellness': RepositoryRow<WellnessRepository>;
	'analysis.coverage': Row<Parameters<RecordingCoverageRepository['save']>[0]>;
	'analysis.climbs': Row<StoredClimb> & { indexes: { trackId: string } };
	'analysis.segments': Row<StoredSegment>;
	'analysis.heatmap': Row<StoredHeatmap>;
	'analysis.thresholds': RepositoryRow<ThresholdHistoryRepository>;
	'analysis.jobs': Row<AnalysisJob>;
	'analysis.samples': Row<RecordingSamples>;
	'outdoor.tracks': Row<StoredTrack> & { indexes: { identity: [number, string] } };
	'outdoor.routes': Row<StoredRoute>;
	'ai-chat.conversations': RepositoryRow<ChatRepository>;
	'persistence.snapshots': { key: string; value: Snapshot };
	'persistence.migrations': { key: string; value: MigrationRecord };
	'devices.saved': Row;
}

// Migrations predating explicit version declarations belong to the v8 baseline.
const legacyVersion = 8;
type Migration = {
	version?: number;
	/** Apply schema and row changes using the caller's active version-change transaction. */
	migrate(db: IDBPDatabase<Schema>, tx: Upgrade): void | Promise<void>;
};
// Load before opening IndexedDB: waiting on module imports could leave the transaction idle.
const modules = import.meta.glob<Migration>('../migrations/*.ts', { eager: true });
// Filenames define execution order; the version only determines upgrade eligibility.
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

/**
 * Advance the schema, migration log and recovery history in one version change.
 * The caller aborts the entire upgrade if a migration or checkpoint write fails.
 */
async function upgrade(
	db: IDBPDatabase<Schema>,
	from: number,
	tx: Upgrade,
	clock: Clock,
	checkpoint?: { version: number; snapshot: Snapshot }
) {
	// A fresh database has no prior state. Otherwise a checkpoint of another version is unsafe.
	if (from > 0 && checkpoint?.version !== from) {
		throw new Error('Storage changed while preparing the migration snapshot. Try again.');
	}
	const hasLegacyLog = db.objectStoreNames.contains('migrations');
	// Older entries used module paths. Compare basenames so they match today's manifest.
	const legacyNames = hasLegacyLog
		? (await tx.objectStore('migrations').getAll()).map((path) =>
				path.slice(path.lastIndexOf('/') + 1)
			)
		: [];
	const applied = new Set(legacyNames);
	const pending = migrations.filter(
		(migration) => migration.version > from && !applied.has(migration.name)
	);
	for (const { migrate } of pending) await migrate(db, tx);

	// The migrations themselves may create these stores. Do not invent dates for old entries.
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

/**
 * Open the shared training database at the highest declared migration version.
 * Compress any pre-upgrade copy on a separate connection before starting the
 * version change. Capture failures prevent the upgrade rather than skipping recovery.
 */
export async function openTrainingDB(clock: Clock = { now: Date.now }, capture = captureSnapshot) {
	const previous = (await globalThis.indexedDB.databases()).find(
		({ name }) => name === databaseName
	);
	let checkpoint: { version: number; snapshot: Snapshot } | undefined;
	if (previous?.version && previous.version < VERSION) {
		const db = await openDB<Schema>(databaseName);
		try {
			// Another tab may have completed the upgrade since databases() returned.
			if (db.version < VERSION) {
				const at = new Date(clock.now()).toISOString();
				checkpoint = { version: db.version, snapshot: await capture(db, at, 'migration') };
			}
		} finally {
			db.close();
		}
	}
	// Preserve the original migration error instead of exposing only IndexedDB's abort.
	let upgradeError: unknown;
	let connection: IDBPDatabase<Schema> | undefined;
	try {
		connection = await openDB<Schema>(databaseName, VERSION, {
			/** Bridge async migration failures to the synchronous IndexedDB upgrade callback. */
			upgrade(db, from, _to, tx) {
				void upgrade(db, from, tx, clock, checkpoint).catch((error: unknown) => {
					upgradeError = error;
					abortTransaction(tx);
				});
			},
			/** Existing connections must close before this tab can change the schema. */
			blocked() {
				console.error('Close other training tabs to upgrade storage.');
			},
			/** Release our connection when another tab needs a version change. */
			blocking() {
				connection?.close();
			}
		});
		return connection;
	} catch (error) {
		throw upgradeError ?? error;
	}
}

/** Expose the local migration log without keeping a connection open between queries. */
export function migrationLog(open = openTrainingDB): MigrationLog {
	return {
		/** Read entries in IndexedDB key order, not necessarily in application-time order. */
		async list() {
			try {
				return ok(await withTrainingDB((db) => db.getAll(migrationsStore), open));
			} catch (error) {
				return storageError('Reading the migration log', error);
			}
		}
	};
}

/** Scope a connection to one awaited operation and release it even when that operation rejects. */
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
