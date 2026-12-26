// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers which figure the athlete chose for the Athlete page.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { BodyChoice, BodyChoiceStore } from '../../domain/ports';

/** The localStorage key that holds the chosen figure. */
export const BODY_CHOICE_KEY = 'tmw.athlete.body';
/** The part of the browser's storage that is used. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/** Only these two values name a figure; anything else counts as never chosen. */
const CHOICES: readonly string[] = ['woman', 'man'];

/**
 * The chosen figure in localStorage: one key, outside IndexedDB backups and cleared by the
 * local erase. A missing or unreadable value counts as never chosen.
 */
export function localBodyChoiceStore(
	storage: () => Storage | undefined = browserStorage
): BodyChoiceStore {
	/** The error when the browser's storage cannot be used. */
	const unavailable = (cause: unknown) =>
		err(`The body setting is unavailable on this device: ${String(cause)}`);
	return {
		/** Reads the choice; null when none was made. */
		read() {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(BODY_CHOICE_KEY);
				return ok(CHOICES.includes(raw ?? '') ? (raw as BodyChoice) : null);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Stores the choice. */
		write(choice) {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.setItem(BODY_CHOICE_KEY, choice);
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
