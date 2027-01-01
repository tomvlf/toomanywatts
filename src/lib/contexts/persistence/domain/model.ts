// SPDX-License-Identifier: Apache-2.0
/**
 * @file What is stored on the device and what goes into a backup. A "store" is one drawer of the
 * browser's database, such as all activities or all GPS tracks.
 */

/** Live stores replaced together on restore and copied into each recovery snapshot. */
export const aggregateStores = [
	'ai-chat.conversations',
	'analysis.athleteClimbs',
	'analysis.climbs',
	'analysis.coverage',
	'analysis.deleted',
	'analysis.heatmap',
	'analysis.jobs',
	'analysis.morning',
	'analysis.namedAttempts',
	'analysis.recordings',
	'analysis.samples',
	'analysis.thresholds',
	'analysis.wellness',
	'analysis.wishes',
	'coaching.audit',
	'coaching.plan',
	'devices.saved',
	'outdoor.routes',
	'outdoor.tracks',
	'riding.sessions',
	'workouts.items',
	'workouts.saved'
] as const;
/** A store that holds training data and so belongs in backups and snapshots. */
export type AggregateStore = (typeof aggregateStores)[number];
/** The recovery snapshot store and the migration log store, which backups treat apart. */
export const snapshotsStore = 'persistence.snapshots';
/** The drawer with the list of changes made to the database's own layout. */
export const migrationsStore = 'persistence.migrations';
/**
 * Stores added after the v3 format shipped. Older files and checkpoints may omit
 * them; restore treats an omitted store as empty rather than rejecting the file.
 */
export const laterBackupStores: readonly AggregateStore[] = [
	'analysis.coverage',
	'analysis.wellness',
	'analysis.climbs',
	'analysis.heatmap',
	'analysis.thresholds',
	'analysis.jobs',
	'analysis.samples',
	'analysis.namedAttempts',
	'analysis.athleteClimbs',
	'analysis.morning',
	'workouts.saved',
	'analysis.wishes',
	'analysis.deleted'
];
/** Stores that no longer exist. Older files may hold their rows, which a restore leaves out. */
export const retiredBackupStores: readonly string[] = ['analysis.segments'];
/** The complete v3 file manifest, including history and informational schema metadata. */
export const backupStores = [...aggregateStores, snapshotsStore, migrationsStore] as const;
/**
 * Device-local stores that are deliberately not backed up or restored: a ride's recovery
 * slices are not training data until the ride is saved, and the heatmaps and digests are
 * derived from the saved data and rebuilt on demand. Erase still clears them.
 */
export const localOnlyStores = [
	'riding.checkpoints',
	'analysis.heatmapLines',
	'analysis.heatmapMaps',
	'analysis.digests'
] as const;
/** The largest backup file, compressed, that a restore reads. */
export const backupFileLimit = 1024 ** 3;
/**
 * The largest expanded backup. An hour recorded every second takes about 0.4 MB, so this holds
 * some 10,000 hours; it only stops a damaged or malicious file that expands without end.
 */
export const backupSizeLimit = 4 * 1024 ** 3;
/** A pre-restore checkpoint takes one of these slots, even with a full imported history. */
export const snapshotLimit = 50;

/** One applied migration file in the migration log. */
export interface MigrationRecord {
	/** Stable migration filename, independent of the bundler's module path. */
	name: string;
	/** UTC application time, unknown for entries carried forward from the legacy log. */
	appliedAt: string | null;
}

/** Local recovery copy: a gzip-compressed v3 backup with no nested snapshots or migration log. */
export interface Snapshot {
	/** The unique name of the copy. */
	id: string;
	/** When it was made. */
	at: string;
	/** The compressed copy itself. */
	bytes: Uint8Array<ArrayBuffer>;
	/** Digest of the compressed bytes, separate from the checksum inside the backup. */
	sha256: string;
	/** Why it was made: by hand, or before a restore, an erase or a change of the database. */
	reason: 'manual' | 'restore' | 'erase' | 'migration';
}

/** A snapshot without its bytes, with its size: what the recovery picker lists. */
export type SnapshotInfo = Omit<Snapshot, 'bytes'> & { sizeBytes: number };

/** Any value JSON can hold: what a backup row may contain. */
export type JsonValue =
	null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
/** One stored record in a backup file, keyed by its ID. */
export type BackupRow = { id: string; [key: string]: JsonValue };
/** JSON representation: snapshot bytes cross the file boundary as base64 strings. */
export type BackupStores = Record<AggregateStore, BackupRow[]> & {
	/** The recovery copies. */
	[snapshotsStore]: (Omit<Snapshot, 'bytes'> & { bytes: string })[];
	/** The changes made to the database's layout. */
	[migrationsStore]: MigrationRecord[];
};

/** The backup file format, version 3: every store in one consistent read, with a checksum. */
export interface BackupV3 {
	/** The version of the file's layout. */
	version: 3;
	/** When the file was made. */
	exportedAt: string;
	/** New exports use the literal "browser", not an identifier for the user's device. */
	device: string;
	/** All rows, drawer by drawer. */
	stores: BackupStores;
	/** Lowercase SHA-256 of the UTF-8 JSON of the preceding fields in declaration order. */
	checksum: string;
}

/** What an export reports: how many records, how big, and where. */
export interface BackupExport {
	/** Includes metadata and history rows as well as live data. */
	records: number;
	/** The size of the file in bytes. */
	bytes: number;
	/** False means the browser initiated a download without returning a file handle. */
	savedToFile: boolean;
}

/** The file that Android's own backup may copy. */
export interface PhoneCopy {
	/** Its size in bytes. */
	bytes: number;
	/** When it was made, in milliseconds since 1970. */
	at: number;
}

/** Google keeps at most this much of one app; a larger file only goes from phone to phone. */
export const phoneBackupLimit = 25 * 1024 * 1024;

/** How Android's own backup stands on this phone. */
export interface PhoneBackupStatus {
	/** `found` is a copy that came along from another phone and waits for an answer. */
	state: 'off' | 'on' | 'found';
	/** The file; null when there is none. */
	copy: PhoneCopy | null;
	/** Whether Google refuses it for its size. */
	tooLarge: boolean;
}

/** Some rows of one store of a verified backup. */
export type RestoreBatch = Readonly<
	/** Rows of training data. */
	| { store: AggregateStore; rows: readonly BackupRow[] }
	/** Recovery copies. */
	| { store: typeof snapshotsStore; rows: readonly Snapshot[] }
>;

/**
 * A backup that was verified as a whole and now hands over its rows a few at a time, so a long
 * history never exists in memory in one piece. The exporting database's migration log is left out.
 */
export interface RestoreSource {
	/** How many rows each store gets; a store that is absent becomes empty. */
	readonly counts: Readonly<Partial<Record<AggregateStore, number>>>;
	/** The recovery copies in the file, without their bytes. */
	readonly snapshots: readonly Omit<Snapshot, 'bytes'>[];
	/** Whether its climbs were found the old way, so they must be worked out again. */
	readonly oldClimbs: boolean;
	/** The next rows, or null after the last. */
	next(): Promise<RestoreBatch | null>;
	/** Release the file; to be called whether or not every row was read. */
	close(): void;
}

/** What a restore reports: rows written, history kept and the checkpoint of the old data. */
export interface RestoreReceipt {
	/** Number of aggregate rows written, excluding recovery copies. */
	records: number;
	/** Imported history only; the new local checkpoint is reported separately. */
	snapshots: number;
	/** The copy made of the data that was replaced, to go back to. */
	checkpointId: string;
}

/** What an erase reports: how many records it deleted. */
export type EraseReceipt = { records: number };

/** Approximate origin-wide byte counts; null means the browser omitted the measurement. */
export interface StorageEstimate {
	/** How much is in use. */
	usageBytes: number | null;
	/** How much the browser allows. */
	quotaBytes: number | null;
}

/** The outcome of the last persistent-storage request and when it was made (epoch ms). */
export interface PersistRequest {
	/** Whether the browser agreed. */
	granted: boolean;
	/** When it was asked. */
	at: number;
}

/** What the storage panel in Settings shows. */
export interface StorageQuota extends StorageEstimate {
	/** Whether the browser promised to keep the data. */
	persistent: boolean;
	/** Null until the app has asked the browser at least once on this device. */
	lastRequest: PersistRequest | null;
}
