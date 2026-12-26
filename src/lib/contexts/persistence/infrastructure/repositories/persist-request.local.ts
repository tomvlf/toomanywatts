// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers whether the browser was asked to keep the data, and what it said.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { PersistRequestLog } from '../../domain/ports';

/** The localStorage key that holds the last persistent-storage request. */
export const PERSIST_REQUEST_KEY = 'tmw.storage.persist';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * The last persistent-storage request in localStorage: one key, outside IndexedDB backups and
 * cleared by the local erase. A malformed value counts as never asked.
 */
export function localPersistRequestLog(
	storage: () => Storage | undefined = browserStorage
): PersistRequestLog {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`Storage settings are unavailable on this device: ${String(cause)}`);
	return {
		/** Reads whether the browser was already asked to keep the data. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(PERSIST_REQUEST_KEY);
				if (raw === null) return ok(null);
				const value: unknown = JSON.parse(raw);
				if (
					typeof value === 'object' &&
					value !== null &&
					'granted' in value &&
					'at' in value &&
					typeof value.granted === 'boolean' &&
					typeof value.at === 'number' &&
					Number.isFinite(value.at)
				)
					return ok({ granted: value.granted, at: value.at });
				return ok(null);
			} catch (cause) {
				if (cause instanceof SyntaxError) return ok(null);
				return unavailable(cause);
			}
		},
		/** Stores that it was asked. */
		write(request) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(
					PERSIST_REQUEST_KEY,
					JSON.stringify({ granted: request.granted, at: request.at })
				);
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
