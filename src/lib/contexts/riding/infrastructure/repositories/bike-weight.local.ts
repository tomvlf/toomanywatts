// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the weight of the bike in this browser.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { BikeWeightStore } from '../../domain/ports';

/** The localStorage key that holds the bike weight. */
export const BIKE_WEIGHT_KEY = 'tmw.cockpit.bike';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * The bike weight in localStorage: one key, outside IndexedDB backups and cleared by the
 * local erase. A missing or unreadable value counts as never set.
 */
export function localBikeWeightStore(
	storage: () => Storage | undefined = browserStorage
): BikeWeightStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`The bike setting is unavailable on this device: ${String(cause)}`);
	return {
		/** Reads the weight of the bike in kilograms; null when unknown. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(BIKE_WEIGHT_KEY);
				const kg = raw === null ? Number.NaN : Number(raw);
				return ok(Number.isFinite(kg) ? kg : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores the weight of the bike. */
		write(kg) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(BIKE_WEIGHT_KEY, String(kg));
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
