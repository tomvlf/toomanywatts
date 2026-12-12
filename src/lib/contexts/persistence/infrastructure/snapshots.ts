import { err, ok } from '$lib/shared-kernel/types';
import { snapshotsStore, type Snapshot, type SnapshotInfo } from '../domain/model';
import type { SnapshotStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot, newestFirst } from './snapshot-data';
import { withStorageWrite } from './write-lock';

const info = ({ bytes, ...snapshot }: Snapshot): SnapshotInfo => ({
	...snapshot,
	sizeBytes: bytes.byteLength
});

export function browserSnapshotStore(
	open = openTrainingDB,
	capture = captureSnapshot
): SnapshotStore {
	return {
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
		async list() {
			try {
				const snapshots = await withTrainingDB((db) => db.getAll(snapshotsStore), open);
				return ok(snapshots.sort(newestFirst).map(info));
			} catch (error) {
				return storageError('Listing recovery snapshots', error);
			}
		},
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
		}
	};
}
