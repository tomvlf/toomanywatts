// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and draws the heatmap.
 */

import { err, ok } from '$lib/shared-kernel/types';
import {
	createGrowDrawing,
	type GrowReply,
	type GrowRequest
} from '../../domain/terrain/heatmap-grow';

/**
 * Draws the heatmap page's roads off the main thread. It holds one sport's roads and answers
 * each frame with a finished picture, which the page only has to put up.
 */
let drawing: ReturnType<typeof createGrowDrawing> | null = null;

/** Sends a finished picture back. */
const reply = (message: GrowReply) =>
	self.postMessage(message, {
		transfer: message.picture.ok ? [message.picture.value] : []
	});

self.onmessage = async ({ data }: MessageEvent<GrowRequest>): Promise<void> => {
	if (data.kind === 'roads') {
		drawing = createGrowDrawing(data.roads, data.colours);
		return;
	}
	if (data.kind === 'detail') {
		drawing?.setDetail(data.detail);
		return;
	}
	const { id, frame } = data;
	try {
		if (!drawing) throw new Error('no roads to draw');
		const pixels = drawing.draw(frame);
		const image = new ImageData(pixels, frame.width, frame.height);
		reply({ id, picture: ok(await createImageBitmap(image)) });
	} catch (error) {
		reply({ id, picture: err(String(error)) });
	}
};
