// SPDX-License-Identifier: Apache-2.0
/** @file The page's side of the painter: asks the worker for pictures and waits for them. */
import type { Painted, PaintJob } from './paint.js';
import type { PainterAnswers, PainterAsks } from './painter.worker';
import { workerLine } from './worker-line';

/** Sends one question to the worker. */
const ask = workerLine<PainterAsks, PainterAnswers>(
	() => new Worker(new URL('./painter.worker.ts', import.meta.url), { type: 'module' })
);

/** Paints drawings, each in all its sizes. */
export const paintDrawings = async (jobs: readonly PaintJob[]): Promise<Painted[]> =>
	(await ask({ kind: 'drawings', jobs })).painted!;

/** Reads a picture file in the sizes asked for, as shares of its own size. */
export const readPicture = async (
	url: string,
	shares: readonly number[] = [1]
): Promise<ImageBitmap[]> => (await ask({ kind: 'file', url, shares })).sizes!;
