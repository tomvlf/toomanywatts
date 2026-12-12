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

export function isCredentialField(key: string) {
	const compact = key.toLowerCase().replace(/[^a-z]/g, '');
	return (
		compact.endsWith('apikey') ||
		['authorization', 'accesstoken', 'refreshtoken', 'bearertoken', 'byok'].includes(compact)
	);
}
