// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes recovery copies and throws the oldest away.
 */

import type { IDBPDatabase, IDBPObjectStore, StoreNames } from 'idb';
import {
	aggregateStores,
	migrationsStore,
	snapshotLimit,
	snapshotsStore,
	type AggregateStore,
	type Snapshot
} from '../domain/model';
import type { BackupEncoder, EncodedBackup, OpenBackupEncoder } from '../domain/backup-codec';
import { backupEncoderInWorker } from './codec';
import type { Schema } from './db';

/** The drawer with the recovery copies. */
type SnapshotObjectStore = Pick<
	IDBPObjectStore<
		Schema,
		readonly StoreNames<Schema>[],
		typeof snapshotsStore,
		'readwrite' | 'versionchange'
	>,
	'add' | 'delete' | 'index'
>;

/** Longest a batch of rows may take to read and hand over, well inside one 50 ms task. */
const BATCH_MS = 15;
/** At most this many rows at once. */
const LARGEST_BATCH = 256;

/**
 * Hand every row of a store to the encoder in key order, a few at a time: one store holds
 * thousands of rows of a hundred bytes and another a megabyte each, so the time the last batch
 * took sets the size of the next. Every read follows the last at once, which keeps the
 * caller's transaction, and so one consistent view of all stores, open.
 */
export async function addStoreRows(
	store: Pick<IDBPObjectStore<Schema, StoreNames<Schema>[], AggregateStore>, 'getAll'>,
	name: AggregateStore,
	encoder: BackupEncoder
): Promise<void> {
	encoder.add(name, []);
	let size = 4;
	let range: IDBKeyRange | undefined;
	for (;;) {
		const rows = await store.getAll(range, size);
		if (!rows.length) return;
		const started = performance.now();
		encoder.add(name, rows);
		if (rows.length < size) return;
		range = IDBKeyRange.lowerBound(rows[rows.length - 1].id, true);
		size =
			performance.now() - started > BATCH_MS
				? Math.max(1, size >> 1)
				: Math.min(LARGEST_BATCH, size * 2);
	}
}

/** Write one backup file; whatever goes wrong while reading also ends the encoder. */
export async function encodeRows(
	open: OpenBackupEncoder,
	exportedAt: string,
	fill: (encoder: BackupEncoder) => Promise<void>
): Promise<EncodedBackup> {
	const encoder = open(exportedAt);
	try {
		await fill(encoder);
		return await encoder.finish();
	} catch (error) {
		encoder.abort();
		throw error;
	}
}

/**
 * Prepare a compressed checkpoint without writing it. Callers can therefore
 * include it in a later restore, erase or version-change transaction without
 * waiting on worker computation inside that transaction. Only live data belongs in a
 * checkpoint, so recovery history cannot grow recursively.
 */
export async function captureSnapshot(
	db: IDBPDatabase<Schema>,
	at: string,
	reason: Snapshot['reason'],
	openEncoder: OpenBackupEncoder = backupEncoderInWorker
): Promise<Snapshot> {
	const names = aggregateStores.filter((name) => db.objectStoreNames.contains(name));
	if (names.length === 0) throw new Error('No data stores are available for a snapshot.');
	const { bytes, sha256 } = await encodeRows(openEncoder, at, async (encoder) => {
		const tx = db.transaction(names);
		for (const name of aggregateStores) {
			// A pre-migration database need not have every current aggregate yet.
			if (names.includes(name)) await addStoreRows(tx.objectStore(name), name, encoder);
			else encoder.add(name, []);
		}
		encoder.add(snapshotsStore, []);
		encoder.add(migrationsStore, []);
		await tx.done;
	});
	return { id: crypto.randomUUID(), at, reason, bytes, sha256 };
}

/** Order ISO timestamp strings descending and break ties by ID for repeatable retention. */
export function newestFirst(a: Pick<Snapshot, 'at' | 'id'>, b: Pick<Snapshot, 'at' | 'id'>) {
	return b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
}

/**
 * Always keep the incoming checkpoint. Trim older existing copies in the caller's
 * transaction so a failed insert cannot leave history partially pruned. Walks the `at`
 * index newest-first and deletes by key, so stored gzip bytes are never deserialized.
 */
export async function addBoundedSnapshot(store: SnapshotObjectStore, snapshot: Snapshot) {
	let cursor = await store.index('at').openCursor(null, 'prev');
	// Keep the newest snapshotLimit - 1 existing copies; everything older is discarded.
	for (let kept = 0; cursor && kept < snapshotLimit - 1; kept++) cursor = await cursor.continue();
	const discard: string[] = [];
	while (cursor) {
		discard.push(cursor.primaryKey as string);
		cursor = await cursor.continue();
	}
	await Promise.all([store.add(snapshot), ...discard.map((key) => store.delete(key))]);
}
