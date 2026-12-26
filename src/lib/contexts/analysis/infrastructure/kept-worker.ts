// SPDX-License-Identifier: Apache-2.0
/**
 * @file A worker is a helper that calculates in the background. This file keeps one ready for the next
 * question, and stops it when nothing happens.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/** The slice of a Worker this helper drives; tests pass a double. */
export type WorkerLike = {
	/** Called with every answer. */
	onmessage: ((event: MessageEvent) => void) | null;
	/** Called when the worker breaks down. */
	onerror: ((event: ErrorEvent) => void) | null;
	/** Called when an answer cannot be read. */
	onmessageerror: ((event: MessageEvent) => void) | null;
	/** Send a message. */
	postMessage(message: unknown, transfer?: Transferable[]): void;
	/** Stop the worker. */
	terminate(): void;
};

/**
 * A worker kept alive between requests and closed after it has been idle, so repeated work
 * does not pay its start-up each time.
 */
export type KeptWorker<Reply> = Readonly<{
	/**
	 * Start the worker if none runs and hold off its idle close until the next answered
	 * request. True when a new worker started: it holds none of the earlier state.
	 */
	ensure(): Result<boolean>;
	/** Post to the running worker without expecting a reply; never starts one. */
	send(message: unknown, transfer?: Transferable[]): Result<void>;
	/** Post to the running worker and wait for its reply; replies arrive in request order. */
	ask(message: unknown, transfer?: Transferable[]): Promise<Result<Reply>>;
	/** Stop the worker now; pending requests fail. */
	close(): void;
}>;

/**
 * One worker kept across consecutive requests instead of one per request, so a backlog of
 * background jobs does not start and load a worker hundreds of times. It answers strictly
 * in order, closes after `idleMs` without requests, and a failure ends it: every pending
 * request gets the failure and the next `ensure` starts afresh. `send` and `ask` never
 * start a worker themselves, so state synced into one is never silently lost midway.
 */
export function keptWorker<Reply>(options: {
	/** Starts the worker. */
	spawn: () => WorkerLike;
	/** Stop after this many milliseconds without work. */
	idleMs: number;
	/** The honest error for a worker that crashed or sent an unreadable reply. */
	failure: string;
	/** What to call it when it cannot start. */
	name: string;
}): KeptWorker<Reply> {
	let worker: WorkerLike | null = null;
	let waiting: ((reply: Result<Reply>) => void)[] = [];
	let idle: ReturnType<typeof setTimeout> | undefined;

	/** Ends the worker and answers every open question with the reason. */
	const stop = (reason: string) => {
		clearTimeout(idle);
		idle = undefined;
		worker?.terminate();
		worker = null;
		const failed = waiting;
		waiting = [];
		for (const resolve of failed) resolve(err(reason));
	};
	/** Ends the worker after a while without questions, to free memory. */
	const armIdle = () => {
		clearTimeout(idle);
		idle = setTimeout(() => {
			if (!waiting.length) stop('The worker was closed.');
		}, options.idleMs);
	};

	return {
		/** Starts the worker if it is not running; true means it is new and empty. */
		ensure() {
			clearTimeout(idle);
			idle = undefined;
			if (worker) return ok(false);
			let started: WorkerLike;
			try {
				started = options.spawn();
			} catch (error) {
				return err(`Cannot start the ${options.name}: ${String(error)}`);
			}
			started.onmessage = ({ data }: MessageEvent<Result<Reply>>) => {
				waiting.shift()?.(data);
				if (!waiting.length) armIdle();
			};
			started.onerror = (event) => {
				event.preventDefault?.();
				stop(options.failure);
			};
			started.onmessageerror = () => stop(options.failure);
			worker = started;
			return ok(true);
		},
		/** Sends a message that needs no answer. */
		send(message, transfer = []) {
			if (!worker) return err(options.failure);
			try {
				worker.postMessage(message, transfer);
				return ok(undefined);
			} catch (error) {
				// A clone/transfer failure throws synchronously instead of rejecting.
				return err(`${options.failure}: ${String(error)}`);
			}
		},
		/** Sends a question and waits for the answer. */
		ask(message, transfer = []) {
			if (!worker) return Promise.resolve(err(options.failure));
			const running = worker;
			return new Promise((resolve) => {
				try {
					waiting.push(resolve);
					running.postMessage(message, transfer);
				} catch (error) {
					// Settle this request and remove its resolver, so the positional reply
					// matching stays aligned with the requests that were actually posted.
					waiting.pop();
					resolve(err(`${options.failure}: ${String(error)}`));
				}
			});
		},
		/** Ends the worker now. */
		close() {
			stop('The worker was closed.');
		}
	};
}
