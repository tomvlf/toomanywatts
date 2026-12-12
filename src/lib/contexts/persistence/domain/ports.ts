import type { Reader, Result } from '$lib/shared-kernel/types';
import type {
	BackupExport,
	EraseReceipt,
	MigrationRecord,
	RestoreReceipt,
	Snapshot,
	SnapshotInfo,
	StorageEstimate
} from './model';
export type { ClockPort as Clock } from '$lib/shared-kernel/types';
export interface DatabasePort<T> extends Reader<T> {
	appendMissing(rows: readonly T[]): Promise<void>;
}
export interface RecordStorePort<T extends { id: string }> extends Reader<T> {
	putAll(rows: readonly T[]): Promise<void>;
	remove(id: string): Promise<void>;
}

export interface StorageQuotaPort {
	estimate(): Promise<Result<StorageEstimate>>;
	persisted(): Promise<Result<boolean>>;
	persist(): Promise<Result<boolean>>;
}

export interface BackupStore {
	exportBackup(exportedAt: string): Promise<Result<BackupExport>>;
	importBackup(at: string): Promise<Result<RestoreReceipt>>;
}

export interface MigrationLog {
	list(): Promise<Result<MigrationRecord[]>>;
}

export interface SnapshotStore {
	create(at: string, reason: Snapshot['reason']): Promise<Result<SnapshotInfo>>;
	list(): Promise<Result<SnapshotInfo[]>>;
	delete(id: string): Promise<Result<void>>;
	restore(id: string, at: string): Promise<Result<RestoreReceipt>>;
}

export interface EraseStore {
	eraseAll(at: string): Promise<Result<EraseReceipt>>;
}
