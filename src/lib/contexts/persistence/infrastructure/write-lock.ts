const writeLock = 'tmw:storage-write';

export function withStorageWrite<T>(operation: () => Promise<T>): Promise<T> {
	const locks = globalThis.navigator?.locks;
	return locks ? locks.request(writeLock, operation) : operation();
}
