import { ok } from '$lib/shared-kernel/types';
import { snapshotsStore, type Snapshot, type SnapshotInfo } from '../domain/model';
import type { SnapshotStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot, newestFirst } from './snapshot-data';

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
				return await withTrainingDB(async (db) => {
					const snapshot = await capture(db, at, reason);
					const tx = db.transaction(snapshotsStore, 'readwrite');
					await Promise.all([addBoundedSnapshot(tx.store, snapshot), tx.done]);
					return ok(info(snapshot));
				}, open);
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
		}
	};
}
