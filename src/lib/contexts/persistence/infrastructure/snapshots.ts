import { ok } from '$lib/shared-kernel/types';
import { snapshotsStore, type Snapshot, type SnapshotInfo } from '../domain/model';
import type { SnapshotStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { addBoundedSnapshot, captureSnapshot } from './snapshot-data';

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
		}
	};
}
