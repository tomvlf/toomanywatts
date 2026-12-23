// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPObjectStore, StoreNames } from 'idb';
import {
	aggregateStores,
	snapshotLimit,
	snapshotsStore,
	type AggregateStore,
	type Snapshot
} from '../domain/model';
import type { SnapshotSource } from '../domain/backup-codec';
import { runCodec } from './codec';
import type { Schema } from './db';

type SnapshotObjectStore = Pick<
	IDBPObjectStore<
		Schema,
		readonly StoreNames<Schema>[],
		typeof snapshotsStore,
		'readwrite' | 'versionchange'
	>,
	'add' | 'delete' | 'index'
>;

/** Collect store-keyed rows for export or recovery using the caller's single read transaction. */
export async function readAggregateRows(
	names: readonly AggregateStore[],
	read: (name: AggregateStore) => Promise<readonly unknown[]>
): Promise<SnapshotSource['data']> {
	return Object.fromEntries(
		await Promise.all(names.map(async (name) => [name, await read(name)] as const))
	);
}

/**
 * Prepare a compressed checkpoint without writing it. Callers can therefore
 * include it in a later restore, erase or version-change transaction without
 * waiting on worker computation inside that transaction.
 */
export async function captureSnapshot(
	db: IDBPDatabase<Schema>,
	at: string,
	reason: Snapshot['reason'],
	/** Hand the collected rows to the codec after the read transaction completes. */
	encode: (input: SnapshotSource) => Promise<Snapshot> = (input) =>
		runCodec({ operation: 'snapshot', input })
) {
	const names = aggregateStores.filter((name) => db.objectStoreNames.contains(name));
	if (names.length === 0) throw new Error('No data stores are available for a snapshot.');
	const tx = db.transaction(names);
	const [data] = await Promise.all([
		// A pre-migration database need not have every current aggregate yet.
		readAggregateRows(aggregateStores, (name) =>
			names.includes(name) ? tx.objectStore(name).getAll() : Promise.resolve([])
		),
		tx.done
	]);
	return encode({ data, at, reason });
}

/** Order ISO timestamp strings descending and break ties by ID for repeatable retention. */
export function newestFirst(a: Snapshot, b: Snapshot) {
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
