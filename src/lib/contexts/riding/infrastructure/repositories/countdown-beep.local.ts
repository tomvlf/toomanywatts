// SPDX-License-Identifier: Apache-2.0
import { err, ok } from '$lib/shared-kernel/types';
import type { CuePreferenceStore } from '../../domain/ports';

export const COUNTDOWN_BEEP_KEY = 'tmw.cockpit.beep';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/**
 * Countdown beep preference in localStorage: one key, outside IndexedDB backups and cleared
 * by the local erase. Anything but the two stored values counts as never chosen (off).
 */
export function localCountdownBeepStore(
	storage: () => Storage | undefined = browserStorage
): CuePreferenceStore {
	const unavailable = (cause: unknown) =>
		err(`Cockpit settings are unavailable on this device: ${String(cause)}`);
	return {
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(COUNTDOWN_BEEP_KEY);
				return ok(raw === 'on' ? true : raw === 'off' ? false : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		write(beep) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(COUNTDOWN_BEEP_KEY, beep ? 'on' : 'off');
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
