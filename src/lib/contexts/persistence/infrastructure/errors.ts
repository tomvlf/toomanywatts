import { err } from '$lib/shared-kernel/types';

export function storageError(action: string, cause: unknown) {
	const detail = cause instanceof Error && cause.message ? ` ${cause.message}` : '';
	return err(`${action} failed.${detail}`);
}

export function abortTransaction(tx: { abort(): void }) {
	try {
		tx.abort();
	} catch (error) {
		if (!(error instanceof DOMException && error.name === 'InvalidStateError')) {
			console.error('Could not abort the storage transaction.', error);
		}
	}
}
