import type { IDBPDatabase } from 'idb';
import {
	aggregateStores,
	snapshotLimit,
	snapshotsStore,
	type RestoreData,
	type RestoreReceipt,
	type Snapshot
} from '../domain/model';
import type { Schema } from './db';
import { abortTransaction } from './errors';
import { addBoundedSnapshot, newestFirst } from './snapshot-data';

export async function replaceTrainingData(
	db: IDBPDatabase<Schema>,
	data: RestoreData['data'],
	checkpoint: Snapshot,
	restoreHistory?: Snapshot[]
): Promise<RestoreReceipt> {
	const tx = db.transaction([...aggregateStores, snapshotsStore], 'readwrite');
	const replace = async () => {
		const counts = await Promise.all(
			aggregateStores.map(async (name) => {
				const store = tx.objectStore(name);
				const rows = data[name] ?? [];
				await store.clear();
				await Promise.all(rows.map((row) => store.add(row)));
				const written = await store.count();
				if (written !== rows.length) throw new Error(`Wrong record count in ${name}.`);
				return written;
			})
		);

		const snapshots = tx.objectStore(snapshotsStore);
		let imported = 0;
		if (restoreHistory) {
			const keep = [...restoreHistory].sort(newestFirst).slice(0, snapshotLimit - 1);
			await snapshots.clear();
			await Promise.all([
				snapshots.add(checkpoint),
				...keep.map((snapshot) => snapshots.add(snapshot))
			]);
			imported = (await snapshots.count()) - 1;
			if (imported !== keep.length) throw new Error('Wrong recovery snapshot count.');
		} else {
			await addBoundedSnapshot(snapshots, checkpoint);
		}

		return {
			records: counts.reduce((total, count) => total + count, 0),
			snapshots: imported,
			checkpointId: checkpoint.id
		};
	};
	const [receipt] = await Promise.all([
		replace().catch((error: unknown) => {
			abortTransaction(tx);
			throw error;
		}),
		tx.done
	]);
	return receipt;
}
