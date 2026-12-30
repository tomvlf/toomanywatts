// SPDX-License-Identifier: Apache-2.0
/**
 * @file Retry helper for transient failures: cold IndexedDB reads on slow machines,
 * a lock query that has not settled yet, a network blip. Pure and injectable, so
 * tests can drive it without real timers.
 */

import type { Result } from './types';

/** Sleep, injectable so tests do not wait in real time. */
export type Sleep = (ms: number) => Promise<void>;

/** The default sleep: a real timer. */
export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call an operation until it returns an ok Result or the attempts run out.
 * Returns the first ok result, or the last result when every attempt failed.
 * Exceptions from the operation count as failed attempts, not as crashes.
 */
export async function retryUntilOk<T>(
	operation: () => Promise<Result<T>>,
	attempts: number,
	backoffMs: number,
	sleep: Sleep = realSleep
): Promise<Result<T>> {
	let last: Result<T> | null = null;
	for (let attempt = 0; attempt < attempts; attempt++) {
		try {
			const result = await operation();
			if (result.ok) return result;
			last = result;
		} catch {
			// A thrown error counts as a failed attempt; the next try may succeed.
		}
		if (attempt < attempts - 1) await sleep(backoffMs);
	}
	// Every attempt failed; return the last result so the caller can report it.
	// When every attempt threw, there is no Result to return: synthesize an error.
	return (
		last ?? {
			ok: false,
			error: `Operation failed after ${attempts} attempts.`
		}
	);
}
