// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins for the database, for tests.
 */

import type {
	BackupStore,
	DatabasePort,
	EraseStore,
	MigrationLog,
	PersistRequestLog,
	PhoneCopyStore,
	RecordStorePort,
	SnapshotStore,
	StorageQuotaPort
} from './ports';
import type {
	BackupExport,
	MigrationRecord,
	PersistRequest,
	PhoneCopy,
	RestoreReceipt,
	SnapshotInfo,
	StorageEstimate
} from './model';
import { err, memoryReader, ok } from '$lib/shared-kernel/types';
/** Share one in-memory collection between workout seeding and subsequent reads. */
export function memoryStore<T extends { id: string }>(): DatabasePort<T> {
	const items: T[] = [];
	return {
		...memoryReader(items),
		/** Keep the first row seen for each ID, even across repeated seed calls. */
		async appendMissing(rows) {
			for (const row of rows) if (!items.some((item) => item.id === row.id)) items.push(row);
		}
	};
}
/** Model editable device records without requiring browser storage in use-case tests. */
export function memoryRecords<T extends { id: string }>(): RecordStorePort<T> {
	const items: T[] = [];
	return {
		...memoryReader(items),
		/** Page in ID order like IndexedDB, whatever order the rows were added in. */
		async listAfter(after, limit) {
			return items
				.filter((item) => after === null || item.id > after)
				.sort((a, b) => (a.id < b.id ? -1 : 1))
				.slice(0, limit);
		},
		/** Replace existing rows in place so updates do not reorder the collection. */
		async putAll(rows) {
			for (const row of rows) {
				const index = items.findIndex((item) => item.id === row.id);
				if (index < 0) items.push(row);
				else items[index] = row;
			}
		},
		/** Match IndexedDB's no-op deletion for a missing device. */
		async remove(id) {
			const index = items.findIndex((item) => item.id === id);
			if (index >= 0) items.splice(index, 1);
		}
	};
}

/** Simulate a fixed quota estimate with independent initial and requested protection. */
export function memoryStorageQuota(
	estimate: StorageEstimate,
	{ persistent = false, grant = true } = {}
): StorageQuotaPort {
	return {
		/** Keep usage constant across permission changes. */
		async estimate() {
			return ok(estimate);
		},
		/** Inspect the last grant without triggering the simulated request. */
		async persisted() {
			return ok(persistent);
		},
		/** A denied request cannot revoke protection already granted. */
		async persist() {
			persistent ||= grant;
			return ok(persistent);
		}
	};
}

/** Keep the last persistent-storage request in memory, as the localStorage adapter does. */
export function memoryPersistRequestLog(initial: PersistRequest | null = null): PersistRequestLog {
	let last = initial;
	return {
		read: () => ok(last),
		/** Remembers the answer. */
		write(request) {
			last = { ...request };
			return ok(undefined);
		}
	};
}

/** Exercise file actions with supplied receipts instead of opening browser pickers. */
export const memoryBackupStore = (
	receipt: BackupExport,
	restored?: RestoreReceipt
): BackupStore => ({
	/** Report the configured export outcome without serializing private data. */
	exportBackup: async () => ok(receipt),
	/** An omitted receipt represents a picker that returned no file. */
	importBackup: async () => (restored ? ok(restored) : err('No backup was selected.'))
});

/** Keep the choice and the copy for Android's backup in memory. */
export function memoryPhoneCopy(on = false, file: PhoneCopy | null = null): PhoneCopyStore {
	return {
		/** Both as they are now. */
		info: async () => ok({ on, file }),
		/** Remember it until the test ends. */
		async choose(next) {
			on = next;
			return ok(undefined);
		},
		/** Ask once whether to stop, like the real store does before its last step. */
		async write(at, stop) {
			if (stop()) return err('Stopped.');
			file = { bytes: 100, at };
			return ok(undefined);
		},
		/** An absent file is no error. */
		async remove() {
			on = false;
			file = null;
			return ok(undefined);
		}
	};
}

/** Supply upgrade history without running schema changes. */
export const memoryMigrationLog = (records: MigrationRecord[] = []): MigrationLog => ({
	/** Return a shallow copy so callers can reorder entries without changing the log. */
	list: async () => ok([...records])
});

/** Model recovery metadata and selection errors, not compression, retention or live records. */
export function memorySnapshots(sizeBytes: number): SnapshotStore {
	// Manual copies and restore checkpoints share the same ID sequence.
	let lastId = 0;
	const snapshots: SnapshotInfo[] = [];
	return {
		/** Put each new entry at the front, independent of the test clock. */
		async create(at, reason) {
			const info: SnapshotInfo = { id: String(++lastId), at, reason, sizeBytes, sha256: 'test' };
			snapshots.unshift(info);
			return ok(info);
		},
		/** Isolate the stored ordering from mutations of the returned array. */
		async list() {
			return ok([...snapshots]);
		},
		/** Surface stale selections instead of reporting a second deletion as successful. */
		async delete(id) {
			const index = snapshots.findIndex((snapshot) => snapshot.id === id);
			if (index < 0) return err('Recovery snapshot not found.');
			snapshots.splice(index, 1);
			return ok(undefined);
		},
		/** Add a rollback entry only for a known ID; this fake holds no rows to copy. */
		async restore(id, at) {
			if (!snapshots.some((snapshot) => snapshot.id === id))
				return err('Recovery snapshot not found.');
			const checkpointId = String(++lastId);
			snapshots.unshift({ id: checkpointId, at, reason: 'restore', sizeBytes, sha256: 'test' });
			return ok({ records: 0, snapshots: 0, checkpointId });
		}
	};
}

/** Keep a private copy of the initial records for repeatable erasure tests. */
export function memoryEraseStore(initial: readonly unknown[]): EraseStore {
	let records = [...initial];
	return {
		/** Count only records present at invocation, so a second erase reports zero. */
		async eraseAll() {
			const count = records.length;
			records = [];
			return ok({ records: count });
		}
	};
}
