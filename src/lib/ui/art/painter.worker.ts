// SPDX-License-Identifier: Apache-2.0
/**
 * @file Paints away from the page, so scrolling and taps never wait for a drawing. It paints drawings
 * of this folder on canvases of its own and reads the picture files of people, and sends the results
 * back as pictures. It knows nothing about the athlete: only shapes, colors and addresses of files.
 */
import { PAINT, type Painted, type PaintJob } from './paint.js';

/** What the page asks for. */
export type PainterAsks =
	| Readonly<{ id: number; kind: 'drawings'; jobs: readonly PaintJob[] }>
	| Readonly<{ id: number; kind: 'file'; url: string; shares: readonly number[] }>;
/** What it gets back: the drawings or the sizes of a file, or why there are none. */
export type PainterAnswers = Readonly<{
	id: number;
	painted?: Painted[];
	sizes?: ImageBitmap[];
	error?: string;
}>;

/** Paints the part of a drawing that lies in `box`, with `k` pixels to one unit. */
function paintBox({ text, color, solid }: PaintJob, [x, y, w, h]: PaintJob['box'], k: number) {
	const canvas = new OffscreenCanvas(Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k)));
	const ctx = canvas.getContext('2d', { alpha: !solid })!;
	ctx.scale(k, k);
	ctx.translate(-x, -y);
	PAINT.art(ctx, text, color);
	return { canvas, ctx };
}

/** The part of a box where the drawing really is, with a little room: empty edges cost time to copy. */
function trim(job: PaintJob, k: number): PaintJob['box'] {
	const { canvas, ctx } = paintBox(job, job.box, k);
	const { width, height } = canvas;
	const { data } = ctx.getImageData(0, 0, width, height);
	let [left, top, right, bottom] = [width, height, -1, -1];
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++)
			if (data[(y * width + x) * 4 + 3]) {
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = y;
			}
	if (right < 0) return [job.box[0], job.box[1], 1 / k, 1 / k];
	const [x, y] = job.box;
	return [x + (left - 1) / k, y + (top - 1) / k, (right - left + 3) / k, (bottom - top + 3) / k];
}

/** Paints one drawing in each of its sizes. */
function paintDrawing(job: PaintJob): Painted {
	const box = job.scales.length > 1 ? trim(job, Math.min(...job.scales)) : job.box;
	return {
		box,
		sizes: job.scales.map((k) => paintBox(job, box, k).canvas.transferToImageBitmap())
	};
}

/** Reads a picture file in each of the sizes, as shares of its own size. */
async function readFile(url: string, shares: readonly number[]): Promise<ImageBitmap[]> {
	const answer = await fetch(url);
	if (!answer.ok) throw new Error(`The picture ${url} answered ${answer.status}.`);
	const whole = await createImageBitmap(await answer.blob());
	return Promise.all(
		shares.map((share) =>
			share === 1
				? whole
				: createImageBitmap(whole, {
						resizeWidth: Math.round(whole.width * share),
						resizeHeight: Math.round(whole.height * share),
						resizeQuality: 'high'
					})
		)
	);
}

/** Sends the answer, handing the pictures over instead of copying them. */
const answer = (message: PainterAnswers) =>
	(self as unknown as Worker).postMessage(message, [
		...(message.painted ?? []).flatMap(({ sizes }) => sizes),
		...(message.sizes ?? [])
	]);

self.onmessage = async ({ data }: MessageEvent<PainterAsks>) => {
	const { id } = data;
	try {
		if (data.kind === 'drawings') answer({ id, painted: data.jobs.map(paintDrawing) });
		else answer({ id, sizes: await readFile(data.url, data.shares) });
	} catch (error) {
		answer({ id, error: String(error) });
	}
};
