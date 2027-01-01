// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes, lists, deletes and restores recovery copies on this device.
 */

import { err, ok } from '$lib/shared-kernel/types';
import {
	snapshotsStore,
	type RestoreSource,
	type Snapshot,
	type SnapshotInfo
} from '../domain/model';
import type { Replacing, SnapshotStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot, newestFirst } from './snapshot-data';
import { withStorageWrite } from './write-lock';
import { replaceTrainingData } from './restore';
import { restoreInWorker } from './codec';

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
	decode: (snapshot: Snapshot) => Promise<RestoreSource> = (input) =>
		restoreInWorker({ operation: 'verifySnapshot', input }),
	/** Runs the replacement while no import is busy; takes its turn before the storage lock. */
	replacing: Replacing = (replace) => replace()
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
		/** Supply newest-first metadata, holding one stored copy in memory at a time. */
		async list() {
			try {
				const copies = await withTrainingDB(async (db) => {
					const found: SnapshotInfo[] = [];
					let cursor = await db.transaction(snapshotsStore).store.openCursor();
					for (; cursor; cursor = await cursor.continue()) found.push(info(cursor.value));
					return found;
				}, open);
				return ok(copies.sort(newestFirst));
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
				return await replacing(() =>
					withStorageWrite(() =>
						withTrainingDB(async (db) => {
							const selected = await db.get(snapshotsStore, id);
							if (!selected) return err('Recovery snapshot not found.');
							const source = await decode(selected);
							try {
								const checkpoint = await capture(db, at, 'restore');
								return ok(await replaceTrainingData(db, source, checkpoint));
							} finally {
								source.close();
							}
						}, open)
					)
				);
			} catch (error) {
				return storageError('Restoring a recovery snapshot', error);
			}
		}
	};
}
