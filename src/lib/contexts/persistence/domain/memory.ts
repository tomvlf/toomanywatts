import type {
	BackupStore,
	DatabasePort,
	EraseStore,
	MigrationLog,
	RecordStorePort,
	SnapshotStore,
	StorageQuotaPort
} from './ports';
import type {
	BackupExport,
	MigrationRecord,
	RestoreReceipt,
	SnapshotInfo,
	StorageEstimate
} from './model';
import { err, memoryReader, ok } from '$lib/shared-kernel/types';
export function memoryStore<T extends { id: string }>(): DatabasePort<T> {
	const items: T[] = [];
	return {
		...memoryReader(items),
		async appendMissing(rows) {
			for (const row of rows) if (!items.some((item) => item.id === row.id)) items.push(row);
		}
	};
}
export function memoryRecords<T extends { id: string }>(): RecordStorePort<T> {
	const items: T[] = [];
	return {
		...memoryReader(items),
		async putAll(rows) {
			for (const row of rows) {
				const index = items.findIndex((item) => item.id === row.id);
				if (index < 0) items.push(row);
				else items[index] = row;
			}
		},
		async remove(id) {
			const index = items.findIndex((item) => item.id === id);
			if (index >= 0) items.splice(index, 1);
		}
	};
}

export function memoryStorageQuota(
	estimate: StorageEstimate,
	{ persistent = false, grant = true } = {}
): StorageQuotaPort {
	return {
		async estimate() {
			return ok(estimate);
		},
		async persisted() {
			return ok(persistent);
		},
		async persist() {
			persistent ||= grant;
			return ok(persistent);
		}
	};
}

export const memoryBackupStore = (
	receipt: BackupExport,
	restored?: RestoreReceipt
): BackupStore => ({
	exportBackup: async () => ok(receipt),
	importBackup: async () => (restored ? ok(restored) : err('No backup was selected.'))
});

export const memoryMigrationLog = (records: MigrationRecord[] = []): MigrationLog => ({
	list: async () => ok([...records])
});

export function memorySnapshots(sizeBytes: number): SnapshotStore {
	let lastId = 0;
	const snapshots: SnapshotInfo[] = [];
	return {
		async create(at, reason) {
			const info: SnapshotInfo = { id: String(++lastId), at, reason, sizeBytes, sha256: 'test' };
			snapshots.unshift(info);
			return ok(info);
		},
		async list() {
			return ok([...snapshots]);
		},
		async delete(id) {
			const index = snapshots.findIndex((snapshot) => snapshot.id === id);
			if (index < 0) return err('Recovery snapshot not found.');
			snapshots.splice(index, 1);
			return ok(undefined);
		},
		async restore(id, at) {
			if (!snapshots.some((snapshot) => snapshot.id === id))
				return err('Recovery snapshot not found.');
			const checkpointId = String(++lastId);
			snapshots.unshift({ id: checkpointId, at, reason: 'restore', sizeBytes, sha256: 'test' });
			return ok({ records: 0, snapshots: 0, checkpointId });
		}
	};
}

export function memoryEraseStore(initial: readonly unknown[]): EraseStore {
	let records = [...initial];
	return {
		async eraseAll() {
			const count = records.length;
			records = [];
			return ok({ records: count });
		}
	};
}
