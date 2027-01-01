// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps pool workout progress on this device only, separately from training backups.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/** The browser storage operations this adapter needs. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const PREFIX = 'tmw:pool-progress:';
/** Return browser storage when this device provides it. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;
/** Build the private local-storage key for one workout. */
const key = (workoutId: string) => PREFIX + encodeURIComponent(workoutId);
/** Keep a completed-step count finite, whole, and within the workout. */
const clamp = (done: number, total: number) =>
	Number.isFinite(done) && Number.isFinite(total)
		? Math.min(Math.max(0, Math.floor(done)), Math.max(0, Math.floor(total)))
		: 0;

/**
 * Create a pool-progress repository backed by local browser storage. What is kept belongs to one
 * day: the same swim next week starts at its first step again.
 */
export function localPoolProgress(
	/** The day it is now, such as "2027-01-01". */
	today: () => string,
	storage: () => Storage | undefined = browserStorage
) {
	/** Explain why progress cannot be read or saved on this device. */
	const unavailable = (cause: unknown) =>
		err(`Pool progress is unavailable on this device: ${String(cause)}`);
	return {
		/** Read how many steps of this workout were completed today. */
		read(workoutId: string, total: number): Result<number> {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const raw = local.getItem(key(workoutId));
				const [day, done] = raw?.split(' ') ?? [];
				return ok(day === today() ? clamp(Number(done), total) : 0);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Save a completed-step count and return the clamped value. */
		write(workoutId: string, done: number, total: number): Result<number> {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				const saved = clamp(done, total);
				local.setItem(key(workoutId), `${today()} ${saved}`);
				return ok(saved);
			} catch (cause) {
				return unavailable(cause);
			}
		},
		/** Remove this workout's saved progress from the device. */
		clear(workoutId: string): Result<void> {
			try {
				const local = storage();
				if (!local) return unavailable('no local storage');
				local.removeItem(key(workoutId));
				return ok(undefined);
			} catch (cause) {
				return unavailable(cause);
			}
		}
	};
}
