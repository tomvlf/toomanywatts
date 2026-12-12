import type { AggregateStore, BackupStores, BackupV3, Snapshot } from './model';
import { migrationsStore, snapshotsStore } from './model';

export type BackupSource = {
	exportedAt: string;
	stores: Partial<Record<AggregateStore, readonly unknown[]>> & {
		[snapshotsStore]: Snapshot[];
		[migrationsStore]: BackupStores[typeof migrationsStore];
	};
};

export type BackupPayload = Omit<BackupV3, 'checksum'>;
export type EncodedBackup = { bytes: Uint8Array<ArrayBuffer>; records: number };
export type SnapshotSource = {
	data: Omit<BackupSource['stores'], typeof snapshotsStore | typeof migrationsStore>;
	at: string;
	reason: Snapshot['reason'];
};

type Inputs = {
	backup: BackupSource;
	snapshot: SnapshotSource;
};
export type CodecOutputs = {
	backup: EncodedBackup;
	snapshot: Snapshot;
};
export type CodecOperation = keyof Inputs;
export type CodecRequest<K extends CodecOperation = CodecOperation> = {
	[P in K]: { operation: P; input: Inputs[P] };
}[K];

export function isCredentialField(key: string) {
	const compact = key.toLowerCase().replace(/[^a-z]/g, '');
	return (
		compact.endsWith('apikey') ||
		['authorization', 'accesstoken', 'refreshtoken', 'bearertoken', 'byok'].includes(compact)
	);
}
