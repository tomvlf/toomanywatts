// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { heatmapLineTransfers, type HeatmapLineIndex } from '../domain/terrain/heatmap-lines';
import type {
	HeatColours,
	HeatmapTileRenderer,
	HeatmapTileReply,
	HeatmapTileRequest
} from '../domain/terrain/heatmap-tiles';

/**
 * Start a tile worker for one line index. The index's buffers move to the worker, so the
 * caller must not use it afterwards. Tiles are answered in request order; a worker
 * failure ends every open request with null instead of leaving the map waiting.
 */
export function openHeatmapTilesInWorker(
	index: HeatmapLineIndex,
	colours: HeatColours
): Result<HeatmapTileRenderer> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/heatmap-tiles.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the heatmap worker: ${String(error)}`);
	}
	const pending = new Map<number, (pixels: Uint8ClampedArray<ArrayBuffer> | null) => void>();
	let nextId = 0;
	let closed = false;
	const failAll = () => {
		for (const resolve of pending.values()) resolve(null);
		pending.clear();
	};
	worker.onmessage = ({ data }: MessageEvent<HeatmapTileReply>) => {
		pending.get(data.id)?.(data.pixels);
		pending.delete(data.id);
	};
	// A dead worker answers nothing ever again: close so later tile requests resolve null
	// instead of posting into the void and never settling.
	const fail = () => {
		if (closed) return;
		closed = true;
		failAll();
		worker.terminate();
	};
	worker.onerror = (event) => {
		event.preventDefault();
		fail();
	};
	worker.onmessageerror = fail;
	const send = (message: HeatmapTileRequest, transfer: Transferable[] = []) =>
		worker.postMessage(message, transfer);
	send({ kind: 'colours', colours });
	send({ kind: 'index', index: { bands: index.bands } }, heatmapLineTransfers(index));
	return ok({
		tile(z, x, y) {
			if (closed) return Promise.resolve(null);
			const id = nextId++;
			return new Promise((resolve) => {
				pending.set(id, resolve);
				try {
					send({ kind: 'tile', id, z, x, y });
				} catch {
					pending.delete(id);
					resolve(null);
				}
			});
		},
		setColours(next) {
			if (!closed) send({ kind: 'colours', colours: next });
		},
		close() {
			fail();
		}
	});
}
