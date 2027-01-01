// SPDX-License-Identifier: Apache-2.0
/**
 * @file Replaces all data with that of a backup, as a whole or not at all.
 */

import type { IDBPDatabase } from 'idb';
import {
	aggregateStores,
	snapshotLimit,
	snapshotsStore,
	type RestoreReceipt,
	type RestoreSource,
	type Snapshot
} from '../domain/model';
import type { Schema } from './db';
import { abortTransaction } from './errors';
import { addBoundedSnapshot, newestFirst } from './snapshot-data';

/** Local-only stores holding nothing but what the app made from the replaced data. */
const derived = ['analysis.heatmapLines', 'analysis.heatmapMaps', 'analysis.digests'] as const;

/**
 * Wait for work outside the database without losing the transaction: a transaction commits by
 * itself as soon as no request is under way, so small ones keep it busy until the work is done.
 */
async function whileOpen<T>(
	/** The drawer that is kept busy with a harmless question. */
	store: { getKey(key: string): Promise<unknown> },
	work: Promise<T>
): Promise<T> {
	let done = false;
	const settled = work.finally(() => (done = true));
	// The failure is thrown below; without this it counts as unhandled while a request runs.
	settled.catch(() => {});
	while (!done) await store.getKey('');
	return settled;
}

/**
 * Install verified data and a checkpoint of the state it replaces atomically, a few rows at a
 * time. File imports replace the recovery copies too (`withHistory`); local recovery retains
 * the existing ones. The local schema log is outside the transaction in both cases.
 * What was made from the replaced data goes with it: a missing heatmap or digest is rebuilt
 * in the background, also when the app is closed right after the restore.
 * Which activities the athlete deleted is the one thing that is added up: a deletion made after
 * the backup still holds, or the next sync would bring the activity back.
 */
export async function replaceTrainingData(
	db: IDBPDatabase<Schema>,
	source: RestoreSource,
	checkpoint: Snapshot,
	withHistory = false
): Promise<RestoreReceipt> {
	const tx = db.transaction([...aggregateStores, ...derived, snapshotsStore], 'readwrite');
	/** Stage all replacements and validate the receipt counts before allowing the commit. */
	const replace = async () => {
		const snapshots = tx.objectStore(snapshotsStore);
		// Reserve a local rollback slot even if every imported copy has a later timestamp.
		const keep = new Set(
			withHistory
				? [...source.snapshots]
						.sort(newestFirst)
						.slice(0, snapshotLimit - 1)
						.map(({ id }) => id)
				: []
		);
		const deletions = tx.objectStore('analysis.deleted');
		const deletedHere = await deletions.getAll();
		// Restore replaces rather than merges, so an absent collection also clears old rows.
		await Promise.all([...aggregateStores, ...derived].map((name) => tx.objectStore(name).clear()));
		if (withHistory) {
			await snapshots.clear();
			await snapshots.add(checkpoint);
		} else await addBoundedSnapshot(snapshots, checkpoint);

		for (;;) {
			const batch = await whileOpen(snapshots, source.next());
			if (!batch) break;
			if (batch.store === snapshotsStore)
				await Promise.all(
					batch.rows.filter(({ id }) => keep.has(id)).map((row) => snapshots.add(row))
				);
			else {
				const store = tx.objectStore(batch.store);
				await Promise.all(batch.rows.map((row) => store.add(row)));
			}
		}

		const counts = await Promise.all(
			aggregateStores.map(async (name) => {
				const written = await tx.objectStore(name).count();
				if (written !== (source.counts[name] ?? 0))
					throw new Error(`Wrong record count in ${name}.`);
				return written;
			})
		);
		// After the check above, which compares with the file alone.
		await Promise.all(deletedHere.map((row) => deletions.put(row)));
		// Climbs from before analysis-016 would be listed beside the better ones found since.
		// Without their rows and jobs, every track is worked out again in the background.
		if (source.oldClimbs)
			await Promise.all([
				tx.objectStore('analysis.climbs').clear(),
				tx
					.objectStore('analysis.jobs')
					.delete(IDBKeyRange.bound('terrain:', 'terrain;', false, true))
			]);
		const imported = withHistory ? (await snapshots.count()) - 1 : 0;
		if (imported !== keep.size) throw new Error('Wrong recovery snapshot count.');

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
