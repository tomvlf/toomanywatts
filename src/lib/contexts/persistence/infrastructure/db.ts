// SPDX-License-Identifier: Apache-2.0
/**
 * @file Opens the browser's own database and brings its layout up to date. When a new version of the app
 * needs another layout, small steps ("migrations") are applied in order, after a recovery copy was
 * made. Everything stays on this device.
 */

import {
	openDB,
	unwrap,
	type DBSchema,
	type IDBPDatabase,
	type IDBPTransaction,
	type StoreNames
} from 'idb';
import type { Workout } from '../../workouts/application/dto';
import type { PlanDto, AuditEntry } from '../../coaching/application/dto';
import type { Conversation } from '../../ai-chat/application/dto';
import type {
	MorningReadingRepository,
	RecordingCoverageRepository,
	RecordingRepository,
	ThresholdHistoryRepository,
	WellnessRepository
} from '../../analysis/domain/ports';
import type {
	AthleteNamedClimb,
	ClimbWish,
	DeletedActivity,
	StoredClimb,
	StoredNamedClimbAttempt
} from '../../analysis/domain/ports';
import type {
	AnalysisJob,
	RecordingSamples,
	StoredHeatmapDetail,
	StoredHeatmapOverview
} from '../../analysis/domain/ports';
import type { StoredRoute, StoredTrack } from '../../outdoor/domain/ports';
import type { TrackPoint } from '../../outdoor/application/dto';
import type { Observation } from '../../analysis/application/dto';
import type { RideCheckpoint } from '../../riding/domain/ports';
import './analysis-settled.local';
import type { ClimbDigest, MonthDigest } from './digests';
import { announceWrite, watchWrites } from './store-writes';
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

/** One row and the name it is found by. */
type Row<T extends { id: string } = { id: string }> = { key: string; value: T };
// Derive foreign row shapes from public readers rather than duplicating their domain models.
type RepositoryRow<T extends Reader<{ id: string }>> = Row<Awaited<ReturnType<T['list']>>[number]>;
/** Typed view of the shared database, including the old log needed only during upgrade. */
export interface Schema extends DBSchema {
	/** The list of changes that very early versions kept. */
	migrations: { key: string; value: string };
	/** The athlete's own workouts. */
	'workouts.items': Row<Workout>;
	/** The rides recorded with this app. */
	'riding.sessions': Row<{ id: string; sport?: string; recordingId?: string }> & {
		/** Ways to find a ride: by its activity or by the workout it followed. */
		indexes: { recordingId: string; workoutId: string };
	};
	/** Slices of rides still recording; local only, never backed up. */
	'riding.checkpoints': Row<RideCheckpoint<Observation, TrackPoint>>;
	/** The training plan. */
	'coaching.plan': {
		/** The unique name of the plan. */
		key: string;
		/** The plan itself. */
		value: PlanDto;
		/** Finds the newest plan. */
		indexes: { generatedAt: number };
	};
	/** Why the coach did what it did. */
	'coaching.audit': {
		/** The unique name of the entry. */
		key: string;
		/** The entry itself. */
		value: AuditEntry;
		/** Finds everything about one plan. */
		indexes: { planId: string };
	};
	/** The activities, without their readings of every second. */
	'analysis.recordings': RepositoryRow<RecordingRepository> & {
		indexes: { trackId: string };
	};
	/** Morning answers on sleep, fatigue, stress and soreness. */
	'analysis.wellness': RepositoryRow<WellnessRepository>;
	/** Resting heart rate, heart rate variability and sleep. */
	'analysis.morning': RepositoryRow<MorningReadingRepository>;
	/** From which day on all activities are here. */
	'analysis.coverage': Row<Parameters<RecordingCoverageRepository['save']>[0]>;
	/** The climbs found in the athlete's rides. */
	'analysis.climbs': Row<StoredClimb> & { indexes: { trackId: string; groupId: string } };
	/** Of earlier versions: `analysis-018` removes it, older migrations still empty it. */
	'analysis.segments': Row<{ id: string }>;
	/** Of earlier versions: only emptied, see `oldHeatmaps`. */
	'analysis.heatmap': Row<{ id: string }>;
	/** Roads prepared for an older heatmap; only emptied now. */
	'analysis.heatmapLines': Row<{ id: string }>;
	/** The heatmap as it is drawn. */
	'analysis.heatmapMaps': Row<StoredHeatmapOverview | StoredHeatmapDetail>;
	/** The athlete's rides over well-known climbs. */
	'analysis.namedAttempts': Row<StoredNamedClimbAttempt> & {
		/** Ways to find them: by ride or by climb. */
		indexes: { trackId: string; namedClimbId: string };
	};
	/** The climbs the athlete gave a name. */
	'analysis.athleteClimbs': Row<AthleteNamedClimb>;
	/** Climbs on the athlete's list, by catalog climb ID. */
	'analysis.wishes': Row<ClimbWish>;
	/** The activities the athlete deleted. */
	'analysis.deleted': Row<DeletedActivity>;
	/** The threshold power, pace and heart rate over time. */
	'analysis.thresholds': RepositoryRow<ThresholdHistoryRepository>;
	/** What still has to be analysed. */
	'analysis.jobs': Row<AnalysisJob> & { indexes: { state: string } };
	/** Small copies of what pages list, see `digests.ts`. */
	'analysis.digests': Row<MonthDigest | ClimbDigest>;
	/** The readings of every second. */
	'analysis.samples': Row<RecordingSamples>;
	/** The GPS tracks. */
	'outdoor.tracks': Row<StoredTrack> & { indexes: { identity: [number, string] } };
	/** The planned routes. */
	'outdoor.routes': Row<StoredRoute>;
	/** The conversations with the AI coach. */
	'ai-chat.conversations': RepositoryRow<Reader<Conversation>>;
	/** The recovery copies. */
	'persistence.snapshots': { key: string; value: Snapshot } & { indexes: { at: string } };
	/** The changes made to this layout. */
	'persistence.migrations': { key: string; value: MigrationRecord };
	/** The known devices. */
	'devices.saved': Row;
	/** Workouts saved for later: the ID of the workout and when it was saved. */
	'workouts.saved': Row<{ id: string; savedAt: number }>;
}

// Migrations predating explicit version declarations belong to the v8 baseline.
const legacyVersion = 8;
/** One step that changes the layout. */
type Migration = {
	/** The version of the database the step belongs to. */
	version?: number;
	/**
	 * True when the migration only adds empty stores or indexes and touches no existing row.
	 * An upgrade made only of these needs no recovery checkpoint: there is nothing to undo,
	 * and serializing a large history for nothing can exceed the browser's string limit.
	 */
	additive?: boolean;
	/**
	 * True when the migration only clears caches derived from the stored tracks, which the
	 * analysis queue rebuilds. A checkpoint would preserve nothing worth restoring.
	 */
	derivedOnly?: boolean;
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
		skipsCheckpoint: modules[path].additive === true || modules[path].derivedOnly === true,
		migrate: modules[path].migrate
	}));
/** The IndexedDB version the app opens: the highest version any migration declares. */
export const VERSION = Math.max(...migrations.map((migration) => migration.version));

/** Whether upgrading from `from` changes existing rows, so a recovery checkpoint must come first. */
export function upgradeNeedsCheckpoint(from: number): boolean {
	return (
		from > 0 &&
		migrations.some((migration) => migration.version > from && !migration.skipsCheckpoint)
	);
}
/** A change of the layout that either succeeds as a whole or leaves everything as it was. */
type Upgrade = IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>;
/** The name of the database. */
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
	// A fresh database has no prior state, and additive steps change none. Otherwise a
	// checkpoint of another version is unsafe.
	if (upgradeNeedsCheckpoint(from) && checkpoint?.version !== from) {
		throw new Error('Storage changed while preparing the migration snapshot. Try again.');
	}
	const hasLegacyLog = db.objectStoreNames.contains('migrations');
	// Older entries used module paths. Compare basenames so they match today's manifest.
	const legacyNames = hasLegacyLog
		? (await tx.objectStore('migrations').getAll()).map((path) =>
				path.slice(path.lastIndexOf('/') + 1)
			)
		: [];
	// A file already recorded in the current log never reruns, even when its declared
	// version was renumbered after it applied (persistence-002 moved from 9 to 31).
	const loggedNames = db.objectStoreNames.contains(migrationsStore)
		? (await tx.objectStore(migrationsStore).getAll()).map((record) => record.name)
		: [];
	const applied = new Set([...legacyNames, ...loggedNames]);
	const pending = migrations.filter(
		(migration) => migration.version > from && !applied.has(migration.name)
	);
	for (const { migrate } of pending) await migrate(db, tx);

	// The migrations themselves may create these stores. Do not invent dates for old entries.
	const log = tx.objectStore(migrationsStore);
	const appliedAt = new Date(clock.now()).toISOString();
	await Promise.all([
		...legacyNames
			.filter((name) => !loggedNames.includes(name))
			.map((name) => log.add({ name, appliedAt: null })),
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
	if (previous?.version && previous.version < VERSION && upgradeNeedsCheckpoint(previous.version)) {
		const db = await openDB<Schema>(databaseName);
		try {
			// Another tab may have completed the upgrade since databases() returned.
			if (db.version < VERSION && upgradeNeedsCheckpoint(db.version)) {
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
				for (const listener of blockedListeners) listener();
			},
			/** Release our connection when another tab needs a version change. */
			blocking() {
				connection?.close();
				if (connection) forgetShared(connection);
			},
			/** The browser closed the connection (storage cleared, disk error): reopen next time. */
			terminated() {
				if (connection) forgetShared(connection);
			}
		});
		watchWrites(unwrap(connection));
		return connection;
	} catch (error) {
		throw upgradeError ?? error;
	}
}

/** Who wants to hear that an update waits for another tab. */
const blockedListeners = new Set<() => void>();
/**
 * Hear when this tab's storage upgrade waits for another tab to close its connection. The
 * open stays pending until then, so the app must say why it is waiting.
 */
export function onUpgradeBlocked(listener: () => void): () => void {
	blockedListeners.add(listener);
	return () => void blockedListeners.delete(listener);
}

/** This tab's one connection, opened on first use and reopened after another tab closed it. */
type SharedConnection = { db?: IDBPDatabase<Schema>; ready: Promise<IDBPDatabase<Schema>> };
/** This tab's connection; undefined until it is needed. */
let shared: SharedConnection | undefined;
/** Drop this tab's connection, because it closed or another tab wants to change the database. */
function forgetShared(db: IDBPDatabase<Schema>) {
	if (shared?.db !== db) return;
	shared = undefined;
	// Another tab may be replacing or deleting the database.
	announceWrite(null);
}
/** This tab's connection, opened when nobody did so before. */
function sharedTrainingDB(): Promise<IDBPDatabase<Schema>> {
	if (!shared) {
		const entry: SharedConnection = {
			ready: openTrainingDB().then((db) => (entry.db = db))
		};
		// A failed open is not cached: the next operation tries again.
		entry.ready.catch(() => {
			if (shared === entry) shared = undefined;
		});
		shared = entry;
	}
	return shared.ready;
}

/** Expose the local migration log. */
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

/**
 * Run one operation on the training database. The default shares this tab's connection:
 * opening one costs several milliseconds on a low-end phone and also lists every database.
 * It closes when another tab upgrades or deletes the database and reopens on next use. A
 * caller-supplied opener gets its own connection, closed after the operation.
 */
export async function withTrainingDB<T>(
	operation: (db: IDBPDatabase<Schema>) => Promise<T>,
	open = openTrainingDB
): Promise<T> {
	if (open === openTrainingDB) return operation(await sharedTrainingDB());
	const db = await open();
	try {
		return await operation(db);
	} finally {
		db.close();
	}
}
