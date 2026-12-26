// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the choices for a ride in this browser.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { CockpitChoiceStore } from '../../domain/ports';

/** The localStorage keys of the two cockpit choices: countdown beeps and keeping the screen on. */
export const COUNTDOWN_BEEP_KEY = 'tmw.cockpit.beep';
/** Where the choice about the screen is kept. */
export const KEEP_SCREEN_ON_KEY = 'tmw.cockpit.wake';
/** The two things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * One cockpit choice in localStorage: one key, outside IndexedDB backups and cleared by the
 * local erase. Anything but the two stored values counts as never chosen (off).
 */
export function localCockpitChoiceStore(
	key: string,
	storage: () => Storage | undefined = browserStorage
): CockpitChoiceStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`Cockpit settings are unavailable on this device: ${String(cause)}`);
	return {
		/** Reads the choice. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(key);
				return ok(raw === 'on' ? true : raw === 'off' ? false : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores the choice. */
		write(on) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(key, on ? 'on' : 'off');
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}

/** Countdown beeps before each step change. */
export const localCountdownBeepStore = (storage?: () => Storage | undefined) =>
	localCockpitChoiceStore(COUNTDOWN_BEEP_KEY, storage);

/** Keeping the screen on during a ride. */
export const localKeepScreenOnStore = (storage?: () => Storage | undefined) =>
	localCockpitChoiceStore(KEEP_SCREEN_ON_KEY, storage);
