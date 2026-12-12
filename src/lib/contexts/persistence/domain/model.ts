export const aggregateStores = [
	'ai-chat.conversations',
	'analysis.recordings',
	'coaching.audit',
	'coaching.plan',
	'devices.saved',
	'outdoor.routes',
	'outdoor.tracks',
	'riding.sessions',
	'workouts.items'
] as const;
export type AggregateStore = (typeof aggregateStores)[number];
export const snapshotsStore = 'persistence.snapshots';
export const migrationsStore = 'persistence.migrations';
export const backupStores = [...aggregateStores, snapshotsStore, migrationsStore] as const;

export interface MigrationRecord {
	name: string;
	appliedAt: string | null;
}

export interface Snapshot {
	id: string;
	at: string;
	bytes: Uint8Array<ArrayBuffer>;
	sha256: string;
	reason: 'manual' | 'restore' | 'erase' | 'migration';
}

export type SnapshotInfo = Omit<Snapshot, 'bytes'> & { sizeBytes: number };

export type JsonValue =
	null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type BackupRow = { id: string; [key: string]: JsonValue };
export type BackupStores = Record<AggregateStore, BackupRow[]> & {
	[snapshotsStore]: (Omit<Snapshot, 'bytes'> & { bytes: string })[];
	[migrationsStore]: MigrationRecord[];
};

export interface BackupV3 {
	version: 3;
	exportedAt: string;
	device: string;
	stores: BackupStores;
	checksum: string;
}

export interface BackupExport {
	records: number;
	bytes: number;
	savedToFile: boolean;
}

export interface StorageEstimate {
	usageBytes: number | null;
	quotaBytes: number | null;
}

export interface StorageQuota extends StorageEstimate {
	persistent: boolean;
}
