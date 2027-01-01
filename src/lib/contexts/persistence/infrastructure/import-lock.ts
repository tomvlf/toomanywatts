// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives one tab at a time the turn to import, sync or restore, with the browser's own locks.
 */

import { memoryImportLock, type ImportLock } from '$lib/shared-kernel/import-lock';

/** The name of the lock, and of the channel that asks its holder to stop; the same in every tab. */
const NAME = 'tmw:import';
/** How long a takeover waits. A holder finishes one request, which may take a minute. */
export const TAKE_OVER_MS = 65_000;

/** The part of a broadcast channel this lock uses. */
type Channel = Pick<BroadcastChannel, 'postMessage' | 'addEventListener' | 'close'>;

/**
 * The turn as a Web Lock, which the browser gives back when a tab closes or crashes. The holder
 * hears over a channel that the athlete wants the turn. Without Web Locks the turn holds within
 * this tab only; every browser the app supports has them over HTTPS.
 */
export function browserImportLock(
	locks: Pick<LockManager, 'request'> | undefined = globalThis.navigator?.locks,
	channel: () => Channel = () => new BroadcastChannel(NAME),
	patience = TAKE_OVER_MS
): ImportLock {
	if (!locks) return memoryImportLock();
	/** Runs the work and listens meanwhile for somebody who wants the turn. */
	const hold = async <T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> => {
		const stop = new AbortController();
		const asked = channel();
		asked.addEventListener('message', () => stop.abort());
		try {
			return await work(stop.signal);
		} finally {
			asked.close();
		}
	};
	return {
		attempt: (work) =>
			locks.request(NAME, { ifAvailable: true }, (lock) => (lock ? hold(work) : null)),
		/** Asks the holder to stop and queues for the turn, but not for ever. */
		async takeOver(work, patienceMs = patience) {
			const giveUp = new AbortController();
			const timer = setTimeout(() => giveUp.abort(), patienceMs);
			let started = false;
			const asking = channel();
			asking.postMessage('stop');
			try {
				return await locks.request(NAME, { signal: giveUp.signal }, () => {
					started = true;
					clearTimeout(timer);
					return hold(work);
				});
			} catch (error) {
				// Only the waiting may end quietly; a failure of the work itself is the caller's.
				if (!started && giveUp.signal.aborted) return null;
				throw error;
			} finally {
				clearTimeout(timer);
				asking.close();
			}
		}
	};
}
