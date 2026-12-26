// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells pages, also in other tabs, that data changed, so they never show old numbers.
 */

/** The stores a write touches; `null` when anything may have changed. */
type Listener = (stores: readonly string[] | null) => void;
/** Everyone who wants to know. */
const listeners = new Set<Listener>();

/**
 * Hear about every write to the training database, from this tab and from others. A listener
 * is told when a write starts and again when it has committed, always before the writer's own
 * promise resolves, so whatever a page reads after its write is new.
 */
export function onStoreWrite(listener: Listener): () => void {
	listeners.add(listener);
	return () => void listeners.delete(listener);
}

/** Tell this tab's listeners; with null when the whole database may be another one. */
export function announceWrite(stores: readonly string[] | null) {
	for (const listener of listeners) listener(stores);
}

/** Store names only, never a row: other tabs learn that something changed, not what. */
let channel: BroadcastChannel | undefined;
/** The line to the app's other tabs; missing in browsers without one. */
function otherTabs(): BroadcastChannel | undefined {
	if (!channel && typeof BroadcastChannel !== 'undefined') {
		channel = new BroadcastChannel('tmw:store-writes');
		channel.onmessage = ({ data }: MessageEvent<string[]>) => announceWrite(data);
		// Node, in tests, would otherwise wait for messages forever.
		(channel as { unref?: () => void }).unref?.();
	}
	return channel;
}

/**
 * Announce the writes of one connection. Every write opens a readwrite transaction on it, so
 * wrapping that one method covers all repositories, restore and erase, present and future.
 */
export function watchWrites(db: IDBDatabase) {
	const tabs = otherTabs();
	const open = db.transaction.bind(db);
	db.transaction = (stores, mode, options) => {
		const tx = open(stores, mode, options);
		if (mode === 'readwrite') {
			const names = [...tx.objectStoreNames];
			announceWrite(names);
			tx.addEventListener('complete', () => {
				announceWrite(names);
				tabs?.postMessage(names);
			});
		}
		return tx;
	};
}
