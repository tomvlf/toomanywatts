import { err } from '$lib/shared-kernel/types';

export function storageError(action: string, cause: unknown) {
	const detail = cause instanceof Error && cause.message ? ` ${cause.message}` : '';
	return err(`${action} failed.${detail}`);
}
