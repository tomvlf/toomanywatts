// SPDX-License-Identifier: Apache-2.0
/**
 * @file A line to a worker that paints: it starts when there is something to ask, answers one promise
 * per question, and stops after a while without questions, so it holds no memory.
 */

/** How long a worker waits for more work before it stops, in milliseconds. */
const IDLE = 20_000;

/** What comes back: the number of the question, and why when it failed. */
type Answer = Readonly<{ id: number; error?: string }>;
/** A question without its number. */
type Numberless<Ask> = Ask extends unknown ? Omit<Ask, 'id'> : never;

/** Opens the line; `make` starts the worker. */
export function workerLine<Ask extends Readonly<{ id: number }>, Reply extends Answer>(
	make: () => Worker
): (question: Numberless<Ask>) => Promise<Reply> {
	/** The worker; null while there is nothing to paint. */
	let worker: Worker | null = null;
	/** The number of the last question. */
	let asked = 0;
	/** Stops the worker when it has been idle for a while. */
	let rest: ReturnType<typeof setTimeout> | undefined;
	/** The questions without an answer yet. */
	const waiting = new Map<
		number,
		{ done: (answer: Reply) => void; failed: (error: Error) => void }
	>();

	/** Ends the worker and tells everyone who still waits why. */
	function stop(reason: string) {
		worker?.terminate();
		worker = null;
		const left = [...waiting.values()];
		waiting.clear();
		for (const { failed } of left) failed(new Error(reason));
	}
	/** Starts the worker, or gives the one that runs. */
	function running(): Worker {
		if (worker) return worker;
		worker = make();
		worker.onmessage = ({ data }: MessageEvent<Reply>) => {
			const question = waiting.get(data.id);
			waiting.delete(data.id);
			if (!waiting.size) rest = setTimeout(() => stop('The painter rests.'), IDLE);
			if (data.error === undefined) question?.done(data);
			else question?.failed(new Error(data.error));
		};
		worker.onerror = (event) => stop(`The painter stopped: ${event.message}`);
		return worker;
	}
	return (question) => {
		clearTimeout(rest);
		return new Promise((done, failed) => {
			const id = ++asked;
			waiting.set(id, { done, failed });
			running().postMessage({ ...question, id });
		});
	};
}
