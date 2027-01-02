// SPDX-License-Identifier: Apache-2.0
/** @file The page's side of the painter: asks the worker for pictures and waits for them. */
import type { Painted, PaintJob } from './paint.js';
import type { PainterAnswers, PainterAsks } from './painter.worker';

/** How long the worker waits for more work before it stops, in milliseconds. */
const IDLE = 20_000;

/** The worker; null while there is nothing to paint. */
let worker: Worker | null = null;
/** The number of the last question. */
let asked = 0;
/** Stops the worker when it has been idle for a while, so it holds no memory. */
let rest: ReturnType<typeof setTimeout> | undefined;
/** The questions without an answer yet. */
const waiting = new Map<
	number,
	{ done: (answer: PainterAnswers) => void; failed: (error: Error) => void }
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
	worker = new Worker(new URL('./painter.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = ({ data }: MessageEvent<PainterAnswers>) => {
		const question = waiting.get(data.id);
		waiting.delete(data.id);
		if (!waiting.size) rest = setTimeout(() => stop('The painter rests.'), IDLE);
		if (data.error === undefined) question?.done(data);
		else question?.failed(new Error(data.error));
	};
	worker.onerror = (event) => stop(`The painter stopped: ${event.message}`);
	return worker;
}

/** Everything the page can ask for, without the number of the question. */
type Question = PainterAsks extends infer Ask
	? Ask extends unknown
		? Omit<Ask, 'id'>
		: never
	: never;

/** Sends one question to the worker. */
function ask(question: Question): Promise<PainterAnswers> {
	clearTimeout(rest);
	return new Promise((done, failed) => {
		const id = ++asked;
		waiting.set(id, { done, failed });
		running().postMessage({ ...question, id });
	});
}

/** Paints drawings, each in all its sizes. */
export const paintDrawings = async (jobs: readonly PaintJob[]): Promise<Painted[]> =>
	(await ask({ kind: 'drawings', jobs })).painted!;

/** Reads a picture file in the sizes asked for, as shares of its own size. */
export const readPicture = async (
	url: string,
	shares: readonly number[] = [1]
): Promise<ImageBitmap[]> => (await ask({ kind: 'file', url, shares })).sizes!;
