// SPDX-License-Identifier: Apache-2.0
// All participating tabs must use the same origin-scoped name, regardless of store.
const writeLock = 'tmw:storage-write';

/**
 * Serialize cooperating writes, including the gap between checkpoint capture and replacement.
 * Without Web Locks, only individual IndexedDB transactions provide isolation.
 */
export function withStorageWrite<T>(operation: () => Promise<T>): Promise<T> {
	const locks = globalThis.navigator?.locks;
	return locks ? locks.request(writeLock, operation) : operation();
}
