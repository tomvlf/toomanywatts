import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StorageQuotaPort } from '../domain/ports';
import { storageError } from './errors';

type BrowserStorage = Pick<StorageManager, 'estimate' | 'persisted' | 'persist'>;

async function read<T>(operation: string, call?: () => Promise<T>): Promise<Result<T>> {
	if (!call) return err(`${operation} is not supported in this browser.`);
	try {
		return ok(await call());
	} catch (error) {
		return storageError(operation, error);
	}
}

export function browserStorageQuota(
	storage: BrowserStorage | undefined = globalThis.navigator?.storage
): StorageQuotaPort {
	return {
		estimate: () =>
			read(
				'Reading storage usage',
				storage?.estimate &&
					(async () => {
						const { usage, quota } = await storage.estimate();
						return { usageBytes: usage ?? null, quotaBytes: quota ?? null };
					})
			),
		persisted: () => read('Checking persistent storage', storage?.persisted?.bind(storage)),
		persist: () => read('Requesting persistent storage', storage?.persist?.bind(storage))
	};
}
