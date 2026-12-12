import type { IDBPDatabase, IDBPObjectStore, StoreNames } from 'idb';
import {
	aggregateStores,
	snapshotsStore,
	type AggregateStore,
	type Snapshot
} from '../domain/model';
import type { SnapshotSource } from '../domain/backup-codec';
import { runCodec } from './codec';
import type { Schema } from './db';

export const snapshotLimit = 10;
type SnapshotObjectStore = Pick<
	IDBPObjectStore<Schema, readonly StoreNames<Schema>[], typeof snapshotsStore, 'readwrite'>,
	'add' | 'delete' | 'getAll'
>;

export async function readAggregateRows(
	names: readonly AggregateStore[],
	read: (name: AggregateStore) => Promise<readonly unknown[]>
): Promise<SnapshotSource['data']> {
	return Object.fromEntries(
		await Promise.all(names.map(async (name) => [name, await read(name)] as const))
	);
}

export async function captureSnapshot(
	db: IDBPDatabase<Schema>,
	at: string,
	reason: Snapshot['reason'],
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

export function newestFirst(a: Snapshot, b: Snapshot) {
	return b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
}

export async function addBoundedSnapshot(store: SnapshotObjectStore, snapshot: Snapshot) {
	const discard = (await store.getAll()).sort(newestFirst).slice(snapshotLimit - 1);
	await Promise.all([store.add(snapshot), ...discard.map(({ id }) => store.delete(id))]);
}
