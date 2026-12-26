// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the chosen colours in the browser.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { isColorSchemeChoice } from '../../domain/color-scheme';
import type { ColorSchemePreferenceStore } from '../../domain/ports';

/** Also read by static/color-scheme.js before first paint; keep the two in step. */
export const COLOR_SCHEME_KEY = 'tmw.color-scheme';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * Color scheme in localStorage: one synchronous key, readable before the app loads so the
 * first paint already has the right colors. Outside IndexedDB backups and cleared by the
 * local erase. An unknown stored value counts as never chosen.
 */
export function localColorSchemeStore(
	storage: () => Storage | undefined = browserStorage
): ColorSchemePreferenceStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`Color settings are unavailable on this device: ${String(cause)}`);
	return {
		/** Reads the chosen colours. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(COLOR_SCHEME_KEY);
				return ok(isColorSchemeChoice(raw) ? raw : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores the chosen colours. */
		write(choice) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(COLOR_SCHEME_KEY, choice);
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
