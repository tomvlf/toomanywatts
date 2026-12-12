// SPDX-License-Identifier: Apache-2.0
import { err, ok } from '$lib/shared-kernel/types';
import {
	snapshotsStore,
	type RestoreData,
	type Snapshot,
	type SnapshotInfo
} from '../domain/model';
import type { SnapshotStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot, newestFirst } from './snapshot-data';
import { withStorageWrite } from './write-lock';
import { replaceTrainingData } from './restore';
import { runCodec } from './codec';

/** Return the compressed size to Settings without retaining the private payload in UI state. */
const info = ({ bytes, ...snapshot }: Snapshot): SnapshotInfo => ({
	...snapshot,
	sizeBytes: bytes.byteLength
});

/** Provide local recovery actions using the same capture and validation paths as file restore. */
export function browserSnapshotStore(
	open = openTrainingDB,
	capture = captureSnapshot,
	/** Verify the stored byte digest and the enclosed v3 document before replacing live data. */
	decode: (snapshot: Snapshot) => Promise<RestoreData> = (input) =>
		runCodec({ operation: 'verifySnapshot', input })
): SnapshotStore {
	return {
		/** Keep cooperating writers out from capture through the retention transaction's commit. */
		async create(at, reason) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const snapshot = await capture(db, at, reason);
						const tx = db.transaction(snapshotsStore, 'readwrite');
						await Promise.all([addBoundedSnapshot(tx.store, snapshot), tx.done]);
						return ok(info(snapshot));
					}, open)
				);
			} catch (error) {
				return storageError('Creating a recovery snapshot', error);
			}
		},
		/** Supply newest-first metadata without decompressing the stored copies. */
		async list() {
			try {
				const snapshots = await withTrainingDB((db) => db.getAll(snapshotsStore), open);
				return ok(snapshots.sort(newestFirst).map(info));
			} catch (error) {
				return storageError('Listing recovery snapshots', error);
			}
		},
		/** Check existence and delete together so a stale selection is not reported as removed. */
		async delete(id) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(snapshotsStore, 'readwrite');
						const [found] = await Promise.all([
							tx.store.getKey(id).then(async (key) => {
								if (key === undefined) return false;
								await tx.store.delete(key);
								return true;
							}),
							tx.done
						]);
						return found ? ok(undefined) : err('Recovery snapshot not found.');
					}, open)
				);
			} catch (error) {
				return storageError('Deleting a recovery snapshot', error);
			}
		},
		/**
		 * Validate the selected copy under the write lock, then checkpoint and replace
		 * live rows. Omit imported history so local copies survive subject to retention.
		 */
		async restore(id, at) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const selected = await db.get(snapshotsStore, id);
						if (!selected) return err('Recovery snapshot not found.');
						const restored = await decode(selected);
						const checkpoint = await capture(db, at, 'restore');
						return ok(await replaceTrainingData(db, restored.data, checkpoint));
					}, open)
				);
			} catch (error) {
				return storageError('Restoring a recovery snapshot', error);
			}
		}
	};
}
