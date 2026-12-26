// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps what was read for a minute, so that one page does not read the same data several times.
 */

import { onStoreWrite } from './store-writes';

/** Rows nobody asked for during this long are let go, so a phone gets its memory back. */
export const KEEP_MS = 60_000;

/**
 * Read a whole store once for everyone. One page asks for the same history from several
 * queries, and copying thousands of rows out of IndexedDB is what makes it slow. The rows are
 * kept until any write to the store, or until they were not read for `KEEP_MS`. Callers get
 * their own array but share the rows, which no one may change. A failed read is not kept.
 */
export function sharedRows<T>(store: string, read: () => Promise<T[]>): () => Promise<T[]> {
	let held: Promise<T[]> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** Forgets the rows kept in memory, so the next reader gets fresh ones. */
	const drop = () => {
		held = undefined;
		clearTimeout(timer);
	};
	onStoreWrite((stores) => {
		if (!stores || stores.includes(store)) drop();
	});
	return async () => {
		const rows = (held ??= read());
		clearTimeout(timer);
		timer = setTimeout(drop, KEEP_MS);
		(timer as { unref?: () => void }).unref?.();
		try {
			return [...(await rows)];
		} catch (error) {
			if (held === rows) drop();
			throw error;
		}
	};
}
