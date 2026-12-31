// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the chosen language in the browser.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { isLanguageChoice } from '../../domain/language';
import type { LanguagePreferenceStore } from '../../domain/ports';

/** The localStorage key; the local erase clears localStorage whole, so this goes with it. */
export const LANGUAGE_KEY = 'tmw.language';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * Language in localStorage: one synchronous key. Outside IndexedDB backups and cleared by the
 * local erase. An unknown stored value counts as never chosen.
 */
export function localLanguageStore(
	storage: () => Storage | undefined = browserStorage
): LanguagePreferenceStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`Language settings are unavailable on this device: ${String(cause)}`);
	return {
		/** Reads the chosen language. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(LANGUAGE_KEY);
				return ok(isLanguageChoice(raw) ? raw : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores the chosen language. */
		write(choice) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(LANGUAGE_KEY, choice);
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
