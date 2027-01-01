// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the app needs from storage. Real code talks to the browser's database; tests use a simple
 * list in memory.
 */

import type { Reader, Result } from '$lib/shared-kernel/types';
import type {
	BackupExport,
	EraseReceipt,
	MigrationRecord,
	PersistRequest,
	PhoneCopy,
	RestoreReceipt,
	Snapshot,
	SnapshotInfo,
	StorageEstimate
} from './model';
export type { ClockPort as Clock } from '$lib/shared-kernel/types';
/**
 * The workout library's store in the shared `tmw` database, lent to the Workouts context
 * (`workouts.idb.ts`) so it never opens IndexedDB itself. Built by `workoutStore()` in
 * `infrastructure/database.ts`; tests use the in-memory fake in `memory.ts`.
 */
export interface DatabasePort<T> extends Reader<T> {
	/** Seed missing workout IDs without overwriting existing local versions. */
	appendMissing(rows: readonly T[]): Promise<void>;
}
/**
 * One plain record store lent to another context: saved devices (`devices.saved`) and outdoor
 * tracks and routes. Persistence owns the database; the owning context owns the row shape and
 * wraps this in its own repository. Built by `recordStore(key)` in `infrastructure/database.ts`.
 */
export interface RecordStorePort<T extends { id: string }> extends Reader<T> {
	/**
	 * At most `limit` rows whose ID sorts after `after` (from the first when null), in ID
	 * order. A long read takes small pages, so no single task deserializes every row.
	 */
	listAfter(after: string | null, limit: number): Promise<T[]>;
	/** Insert or replace the supplied device records, leaving unrelated IDs alone. */
	putAll(rows: readonly T[]): Promise<void>;
	/** Forget a device; an already-absent ID is not an error. */
	remove(id: string): Promise<void>;
}

/**
 * The browser's storage estimate and eviction protection (`navigator.storage`), for the storage
 * panel in Settings (`GetStorageQuota`) and the once-per-launch request
 * (`EnsurePersistentStorage`). Production: `infrastructure/quota.ts`.
 */
export interface StorageQuotaPort {
	/** Report origin-wide usage and capacity rather than guaranteed free space. */
	estimate(): Promise<Result<StorageEstimate>>;
	/** Inspect current eviction protection without requesting a change. */
	persisted(): Promise<Result<boolean>>;
	/** Request protection after opt-in; a successful call may still return false. */
	persist(): Promise<Result<boolean>>;
}

/**
 * The last persistent-storage request, kept outside IndexedDB backups and cleared by erase.
 * `EnsurePersistentStorage` writes it; `GetStorageQuota` reads it so Settings offers a retry
 * only after a refusal.
 * Production: `repositories/persist-request.local.ts` (localStorage `tmw.storage.persist`).
 */
export interface PersistRequestLog {
	/** The last request; null when there was none. */
	read(): Result<PersistRequest | null>;
	/** Remember a request. */
	write(request: PersistRequest): Result<void>;
}

/**
 * Runs a replacement of all data. Composition supplies it: it stops a running import, and makes
 * the rest of the app forget what it noted outside the database about the replaced data.
 */
export type Replacing = (
	replace: () => Promise<Result<RestoreReceipt>>
) => Promise<Result<RestoreReceipt>>;

/**
 * Whole-database backup files for `ExportBackup` and `ImportBackup`. Production:
 * `infrastructure/backup.ts`, which compresses, checks and decodes in the backup worker, off the
 * main thread. Credentials and local-only stores are left out.
 */
export interface BackupStore {
	/** Save a consistent local export and report whether a file handle was obtained. */
	exportBackup(exportedAt: string): Promise<Result<BackupExport>>;
	/** After confirmation, select and validate a file before replacing data and history. */
	importBackup(at: string): Promise<Result<RestoreReceipt>>;
}

/**
 * The one backup file in the folder that Android's own backup may copy, for `KeepPhoneBackup`.
 * Production: `gateways/phone-copy.ts`, through the native plugin of the Android app.
 */
export interface PhoneCopyStore {
	/** Whether the athlete said yes on this phone, and the file; null when there is none. */
	info(): Promise<Result<{ on: boolean; file: PhoneCopy | null }>>;
	/** Remember the choice, outside every backup. */
	choose(on: boolean): Promise<Result<void>>;
	/** Make the file again at this time; the old one stays when `stop` ends it halfway. */
	write(at: number, stop: () => boolean): Promise<Result<void>>;
	/** Forget the choice and delete the file. */
	remove(): Promise<Result<void>>;
}

/**
 * Read-only view of which migration files this device has applied and when. Only the upgrade
 * in `infrastructure/db.ts` writes the log; `migrationLog()` there implements this port.
 */
export interface MigrationLog {
	/** Read local upgrade history, including legacy entries with unknown dates. */
	list(): Promise<Result<MigrationRecord[]>>;
}

/**
 * On-device recovery copies (`persistence.snapshots`) for the create, list, delete and restore
 * use cases. The upgrade also takes one before a migration that changes rows. Only the newest
 * 50 are kept. Production: `infrastructure/snapshots.ts`.
 */
export interface SnapshotStore {
	/** Capture the current aggregates and return metadata for the retained copy. */
	create(at: string, reason: Snapshot['reason']): Promise<Result<SnapshotInfo>>;
	/** Supply the recovery picker with metadata, newest first. */
	list(): Promise<Result<SnapshotInfo[]>>;
	/** Remove only the requested recovery copy; report a missing ID. */
	delete(id: string): Promise<Result<void>>;
	/** After confirmation, recover live data and checkpoint the state being replaced. */
	restore(id: string, at: string): Promise<Result<RestoreReceipt>>;
}

/**
 * Delete everything the app stored on this device, for `EraseAllData` after the typed
 * confirmation. No recovery copy is made. Production: `infrastructure/erase.ts`.
 */
export interface EraseStore {
	/** Clear local app data after confirmation; a failure can indicate partial cleanup. */
	eraseAll(): Promise<Result<EraseReceipt>>;
}
