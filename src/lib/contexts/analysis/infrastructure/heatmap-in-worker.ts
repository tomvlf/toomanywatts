// SPDX-License-Identifier: Apache-2.0
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { err, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { HeatmapLineIndex, HeatmapLinesRequest } from '../domain/terrain/heatmap-lines';

/** Fixes per worker message: large enough for throughput, bounded for low-power phones. */
export const HEATMAP_BATCH_POINTS = 10_000;

/**
 * Send one sport's stored lines to the heatmap worker in batches and get the line index
 * back with its buffers transferred. The lines cross as stored polyline text and are
 * decoded only in the worker. A batch closes once it holds HEATMAP_BATCH_POINTS fixes and
 * never splits a track, so the worker can skip a track with a corrupt line whole.
 */
export async function buildHeatmapLinesInWorker(input: {
	sport: SportId;
	tracks: readonly TrackLines[];
}): Promise<Result<HeatmapLineIndex>> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/heatmap-lines.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the heatmap worker: ${String(error)}`);
	}
	try {
		return await new Promise<Result<HeatmapLineIndex>>((resolve) => {
			worker.onmessage = ({ data }: MessageEvent<Result<HeatmapLineIndex>>) => resolve(data);
			worker.onerror = (event) => {
				event.preventDefault();
				resolve(err(event.message || 'The heatmap worker failed.'));
			};
			worker.onmessageerror = () => resolve(err('The heatmap worker returned unreadable data.'));
			const send = (message: HeatmapLinesRequest) => worker.postMessage(message);
			send({ kind: 'lines-begin', sport: input.sport });
			let batch: (readonly string[])[] = [];
			let fixes = 0;
			for (const track of input.tracks) {
				batch.push(track.segments);
				fixes += track.fixes;
				if (fixes < HEATMAP_BATCH_POINTS) continue;
				send({ kind: 'lines-add', tracks: batch });
				batch = [];
				fixes = 0;
			}
			if (batch.length) send({ kind: 'lines-add', tracks: batch });
			send({ kind: 'lines-end' });
		});
	} finally {
		worker.terminate();
	}
}
