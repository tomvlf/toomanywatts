// SPDX-License-Identifier: Apache-2.0
/**
 * @file The few building blocks every part of the app shares: a name for a stored item, a clock, and one
 * way to say "it worked" or "it failed, because…". Functions return a Result instead of crashing,
 * so a failure always reaches the screen.
 */

/** The unique name of a stored item. */
export type ID = string;
/** Shared, structured-cloneable outcome when the payload itself can cross a worker boundary. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
/** Keep a successful empty or nullable measurement distinct from a failed operation. */
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
/** Propagate a failure through any result type without supplying a substitute value. */
export const err = (error: string): Result<never> => ({ ok: false, error });
/** What an error says, in words. */
const said = (error: unknown) =>
	error instanceof Error && error.message ? error.message : String(error);
/** Run work that may throw, such as a read of storage, and give its failure as a result in words. */
export async function attempt<T>(doing: string, run: () => Promise<Result<T>>): Promise<Result<T>> {
	try {
		return await run();
	} catch (error) {
		return err(`${doing}: ${said(error)}`);
	}
}
/**
 * Ask something for a button on screen. Work that throws answers as a failure too, so the button is
 * always freed and the reader always hears what went wrong.
 */
export async function settled<R extends { ok: boolean }>(
	ask: () => Promise<R>
): Promise<R | { ok: false; error: string }> {
	try {
		return await ask();
	} catch (error) {
		return { ok: false, error: said(error) };
	}
}
/** The current time, injected wherever a result depends on it, so tests can fix it. */
export interface ClockPort {
	/** Milliseconds on the caller's time base; use the same clock for related observations. */
	now(): number;
}
/** Freeze the decision time so date-sensitive use cases can be replayed deterministically. */
export const fixedClock = (time: number): ClockPort => ({ now: () => time });
/** Common read side of local repositories. A missing ID is not a storage failure. */
export interface Reader<T> {
	/** Retrieve the collection for queries that aggregate or filter across local records. */
	list(): Promise<T[]>;
	/** Look up one record directly for detail pages and event-driven consumers. */
	get(id: ID): Promise<T | undefined>;
}
/** Expose a live backing array through the same asynchronous contract as storage adapters. */
export function memoryReader<T extends { id: ID }>(items: readonly T[]): Reader<T> {
	return {
		/** Callers may sort the result without reordering the repository; rows are still shared. */
		async list() {
			return [...items];
		},
		/** Match stable IDs, not positions that change as new records arrive. */
		async get(id) {
			return items.find((item) => item.id === id);
		}
	};
}
