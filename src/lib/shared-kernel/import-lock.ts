// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes sure only one import, sync, restore or erase is busy at a time, over all open tabs. Two
 * imports side by side would each store every ride.
 */

/**
 * One turn for the whole device. Whoever holds it may bring activities in or replace the data.
 * Take it before the storage lock, never after, so the two can never wait for each other.
 */
export interface ImportLock {
	/**
	 * Run now, or answer null when something else is busy. For work in the background, which can
	 * wait for its next turn. `signal` aborts when the athlete starts something that needs the turn:
	 * stop at the next safe moment and store nothing more.
	 */
	attempt<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T | null>;
	/**
	 * Ask whoever is busy to stop, wait for that, then run. For what the athlete starts by hand.
	 * Null when the other did not stop in time, such as a file import, which cannot pause.
	 * `patienceMs` shortens the wait for what must not be kept up.
	 */
	takeOver<T>(work: (signal: AbortSignal) => Promise<T>, patienceMs?: number): Promise<T | null>;
}

/** What the athlete reads when something else does not stop in time. */
export const IMPORT_BUSY =
	'Another import is still running, here or in another tab. Try again when it is done.';

/** An in-memory lock for tests; `patient` false gives up at once instead of waiting. */
export function memoryImportLock(patient = true): ImportLock {
	let busy: { stop: AbortController; done: Promise<unknown> } | null = null;
	/** Runs the work as the one that holds the turn. */
	const hold = async <T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> => {
		const stop = new AbortController();
		const running = work(stop.signal);
		const mine = { stop, done: running.catch(() => undefined) };
		busy = mine;
		try {
			return await running;
		} finally {
			if (busy === mine) busy = null;
		}
	};
	return {
		attempt: async (work) => (busy ? null : hold(work)),
		/** Stops the one that is busy first. */
		async takeOver(work) {
			while (busy) {
				busy.stop.abort();
				if (!patient) return null;
				await busy.done;
			}
			return hold(work);
		}
	};
}
