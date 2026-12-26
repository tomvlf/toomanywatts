// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws the heatmap in the background, so the page stays smooth.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	detailTransfers,
	growTransfers,
	type GrowRenderer,
	type GrowReply,
	type GrowRequest
} from '../domain/terrain/heatmap-grow';

/**
 * Start the drawing worker. It can start before there are roads, so its code loads while they
 * are read. A dead worker answers every open and later request with an error instead of
 * leaving the page waiting.
 */
export function openHeatmapGrowInWorker(): Result<GrowRenderer> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/heatmap-grow.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the map worker: ${String(error)}`);
	}
	const waiting = new Map<number, (picture: Result<ImageBitmap>) => void>();
	let nextId = 0;
	let ended: Result<never> | null = null;
	/** Stops the worker and answers every open question with the reason. */
	const end = (reason: string) => {
		if (ended) return;
		ended = err(reason);
		worker.terminate();
		for (const resolve of waiting.values()) resolve(ended);
		waiting.clear();
	};
	worker.onmessage = ({ data }: MessageEvent<GrowReply>) => {
		waiting.get(data.id)?.(data.picture);
		waiting.delete(data.id);
	};
	worker.onerror = (event) => {
		event.preventDefault();
		end(event.message || 'The map worker failed.');
	};
	worker.onmessageerror = () => end('The map worker returned unreadable data.');
	/** Sends a message to the worker. */
	const send = (message: GrowRequest, transfer: Transferable[] = []) =>
		worker.postMessage(message, transfer);
	return ok({
		/** Hands over the roads and their colours; the data moves instead of being copied. */
		setRoads(roads, colours) {
			const { coords, starts, fresh, ends, pieces } = roads;
			if (ended) return;
			const drawn = { coords, starts, fresh, ends, pieces };
			send({ kind: 'roads', roads: drawn, colours }, growTransfers(roads));
		},
		/** Hands over a detailed piece of the map. */
		setDetail({ piece, coords, starts, fresh, ends }) {
			if (ended) return;
			const detail = { piece, coords, starts, fresh, ends };
			send({ kind: 'detail', detail }, detailTransfers(detail));
		},
		/** Asks for one picture. */
		draw(frame) {
			if (ended) return Promise.resolve(ended);
			const id = nextId++;
			return new Promise((resolve) => {
				waiting.set(id, resolve);
				send({ kind: 'frame', id, frame });
			});
		},
		close: () => end('The map was closed.')
	});
}
