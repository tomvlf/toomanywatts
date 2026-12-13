// SPDX-License-Identifier: Apache-2.0
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { err, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	HeatmapBuildRequest,
	HeatPoint,
	HeatmapResolution,
	HeatmapResult
} from '../domain/terrain/heatmap';

/** Fixes per worker message: large enough for throughput, bounded for low-power phones. */
export const HEATMAP_BATCH_POINTS = 10_000;

/**
 * Stream one sport's saved tracks into the terrain worker as bounded fix batches. The
 * worker holds only visited cells and running sums; this adapter owns the worker until
 * it produces a Result or fails, and storage and events stay on the calling thread.
 */
export async function buildHeatmapInWorker(input: {
	sport: SportId;
	resolution: HeatmapResolution;
	tracks: readonly Track[];
}): Promise<Result<HeatmapResult>> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the terrain worker: ${String(error)}`);
	}
	try {
		return await new Promise<Result<HeatmapResult>>((resolve) => {
			worker.onmessage = ({ data }: MessageEvent<Result<HeatmapResult>>) => resolve(data);
			/** Surface worker failures through the command rather than falling back to the UI thread. */
			worker.onerror = (event) => {
				event.preventDefault();
				resolve(err(event.message || 'The terrain worker failed.'));
			};
			/** An unreadable reply cannot be stored as a heatmap. */
			worker.onmessageerror = () => resolve(err('The terrain worker returned unreadable data.'));
			const send = (message: HeatmapBuildRequest) => worker.postMessage(message);
			send({ kind: 'cells-begin', sport: input.sport, resolution: input.resolution });
			// Batches bound both the message payload and the worker's running state; a
			// later batch never waits on the aggregate, only on the previous post.
			const batch: HeatPoint[] = [];
			for (const track of input.tracks) {
				for (const segment of track.segments) {
					for (const point of segment.points) {
						batch.push({ lat: point.lat, lng: point.lng, speedMps: point.speedMps });
						if (batch.length >= HEATMAP_BATCH_POINTS) {
							send({ kind: 'cells-add', points: batch.splice(0) });
						}
					}
				}
			}
			if (batch.length) send({ kind: 'cells-add', points: batch.splice(0) });
			send({ kind: 'cells-end' });
		});
	} finally {
		worker.terminate();
	}
}
