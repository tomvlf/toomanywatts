// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a failure of the browser's storage into words, and undoes a half-finished change.
 */

import { err } from '$lib/shared-kernel/types';

/** Translate a rejected browser operation into an action-specific failure for the caller. */
export function storageError(action: string, cause: unknown) {
	const detail = cause instanceof Error && cause.message ? ` ${cause.message}` : '';
	return err(`${action} failed.${detail}`);
}

/**
 * Roll back a failed multi-request write without masking its original error.
 * IndexedDB may have finished aborting before the rejection handler runs.
 */
export function abortTransaction(tx: { abort(): void }) {
	try {
		tx.abort();
	} catch (error) {
		if (!(error instanceof DOMException && error.name === 'InvalidStateError')) {
			console.error('Could not abort the storage transaction.', error);
		}
	}
}
