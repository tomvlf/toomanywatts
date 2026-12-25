// SPDX-License-Identifier: Apache-2.0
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

/** Local-only stores holding nothing but what the app made from the replaced data. */
const derived = ['analysis.heatmapLines', 'analysis.heatmapMaps', 'analysis.digests'] as const;

/**
 * Install verified data and a checkpoint of the state it replaces atomically.
 * File imports supply history (possibly empty); local recovery omits it to retain
 * existing copies. The local schema log is outside the transaction in both cases.
 * What was made from the replaced data goes with it: a missing heatmap or digest is rebuilt
 * in the background, also when the app is closed right after the restore.
 */
export async function replaceTrainingData(
	db: IDBPDatabase<Schema>,
	data: RestoreData['data'],
	checkpoint: Snapshot,
	restoreHistory?: Snapshot[]
): Promise<RestoreReceipt> {
	const tx = db.transaction([...aggregateStores, ...derived, snapshotsStore], 'readwrite');
	/** Stage all replacements and validate the receipt counts before allowing the commit. */
	const replace = async () => {
		const counts = await Promise.all(
			aggregateStores.map(async (name) => {
				const store = tx.objectStore(name);
				// Restore replaces rather than merges, so an absent collection also clears old rows.
				const rows = data[name] ?? [];
				await store.clear();
				await Promise.all(rows.map((row) => store.add(row)));
				const written = await store.count();
				if (written !== rows.length) throw new Error(`Wrong record count in ${name}.`);
				return written;
			})
		);

		await Promise.all(derived.map((name) => tx.objectStore(name).clear()));

		const snapshots = tx.objectStore(snapshotsStore);
		let imported = 0;
		if (restoreHistory) {
			// Reserve a local rollback slot even if every imported copy has a later timestamp.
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
	// Explicitly abort on validation errors too; never return a receipt before tx.done.
	const [receipt] = await Promise.all([
		replace().catch((error: unknown) => {
			abortTransaction(tx);
			throw error;
		}),
		tx.done
	]);
	return receipt;
}
