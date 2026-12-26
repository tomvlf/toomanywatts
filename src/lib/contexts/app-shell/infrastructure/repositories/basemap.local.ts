// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the map choice in the browser.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { isBasemapChoice } from '../../domain/basemap';
import type { BasemapPreferenceStore } from '../../domain/ports';

/** The localStorage key that holds the basemap choice. */
export const BASEMAP_KEY = 'tmw.basemap';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * Basemap preference in localStorage: one synchronous key, outside IndexedDB backups and
 * cleared by the local erase. An unknown stored value counts as never chosen, so a
 * corrupted entry falls back to the offline grid and never turns tiles on.
 */
export function localBasemapStore(
	storage: () => Storage | undefined = browserStorage
): BasemapPreferenceStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`Map settings are unavailable on this device: ${String(cause)}`);
	return {
		/** Reads whether the street map may be loaded. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(BASEMAP_KEY);
				return ok(isBasemapChoice(raw) ? raw : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores that choice. */
		write(choice) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(BASEMAP_KEY, choice);
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
