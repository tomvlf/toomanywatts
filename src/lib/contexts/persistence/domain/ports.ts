// SPDX-License-Identifier: Apache-2.0
import type { Reader, Result } from '$lib/shared-kernel/types';
import type {
	BackupExport,
	EraseReceipt,
	MigrationRecord,
	PersistRequest,
	RestoreReceipt,
	Snapshot,
	SnapshotInfo,
	StorageEstimate
} from './model';
export type { ClockPort as Clock } from '$lib/shared-kernel/types';
export interface DatabasePort<T> extends Reader<T> {
	/** Seed missing workout IDs without overwriting existing local versions. */
	appendMissing(rows: readonly T[]): Promise<void>;
}
export interface RecordStorePort<T extends { id: string }> extends Reader<T> {
	/** Insert or replace the supplied device records, leaving unrelated IDs alone. */
	putAll(rows: readonly T[]): Promise<void>;
	/** Forget a device; an already-absent ID is not an error. */
	remove(id: string): Promise<void>;
}

export interface StorageQuotaPort {
	/** Report origin-wide usage and capacity rather than guaranteed free space. */
	estimate(): Promise<Result<StorageEstimate>>;
	/** Inspect current eviction protection without requesting a change. */
	persisted(): Promise<Result<boolean>>;
	/** Request protection after opt-in; a successful call may still return false. */
	persist(): Promise<Result<boolean>>;
}

/** The last persistent-storage request, kept outside IndexedDB backups and cleared by erase. */
export interface PersistRequestLog {
	read(): Result<PersistRequest | null>;
	write(request: PersistRequest): Result<void>;
}

export interface BackupStore {
	/** Save a consistent local export and report whether a file handle was obtained. */
	exportBackup(exportedAt: string): Promise<Result<BackupExport>>;
	/** After confirmation, select and validate a file before replacing data and history. */
	importBackup(at: string): Promise<Result<RestoreReceipt>>;
}

export interface MigrationLog {
	/** Read local upgrade history, including legacy entries with unknown dates. */
	list(): Promise<Result<MigrationRecord[]>>;
}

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

export interface EraseStore {
	/** Clear local app data after confirmation; a failure can indicate partial cleanup. */
	eraseAll(): Promise<Result<EraseReceipt>>;
}
