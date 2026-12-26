// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the browser how much room there is.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StorageQuotaPort } from '../domain/ports';
import { storageError } from './errors';

/** The three things this file needs from the browser. */
type BrowserStorage = Pick<StorageManager, 'estimate' | 'persisted' | 'persist'>;

/** Distinguish a missing browser capability from a supported call that rejected. */
async function read<T>(operation: string, call?: () => Promise<T>): Promise<Result<T>> {
	if (!call) return err(`${operation} is not supported in this browser.`);
	try {
		return ok(await call());
	} catch (error) {
		return storageError(operation, error);
	}
}

/** Adapt the origin's StorageManager for Settings without requesting persistence on construction. */
export function browserStorageQuota(
	storage: BrowserStorage | undefined = globalThis.navigator?.storage
): StorageQuotaPort {
	return {
		/** Preserve reported zeroes and mark missing byte counts as unknown. */
		estimate: () =>
			read(
				'Reading storage usage',
				storage?.estimate &&
					(async () => {
						const { usage, quota } = await storage.estimate();
						return { usageBytes: usage ?? null, quotaBytes: quota ?? null };
					})
			),
		/** Check protection on page entry without prompting the browser. */
		persisted: () => read('Checking persistent storage', storage?.persisted?.bind(storage)),
		/** Forward the explicit request, including a normal false result on denial. */
		persist: () => read('Requesting persistent storage', storage?.persist?.bind(storage))
	};
}
