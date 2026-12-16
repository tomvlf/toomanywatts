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
import type { HeatmapLineIndex, HeatmapLinesRequest } from '../domain/terrain/heatmap-lines';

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

/**
 * Stream one sport's saved tracks into the terrain worker as line batches and get the
 * line index back with its buffers transferred. Each GPS segment starts a new polyline,
 * so a pause in recording is never drawn as a straight line across the map.
 */
export async function buildHeatmapLinesInWorker(input: {
	sport: SportId;
	tracks: readonly Track[];
}): Promise<Result<HeatmapLineIndex>> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the terrain worker: ${String(error)}`);
	}
	try {
		return await new Promise<Result<HeatmapLineIndex>>((resolve) => {
			worker.onmessage = ({ data }: MessageEvent<Result<HeatmapLineIndex>>) => resolve(data);
			worker.onerror = (event) => {
				event.preventDefault();
				resolve(err(event.message || 'The terrain worker failed.'));
			};
			worker.onmessageerror = () => resolve(err('The terrain worker returned unreadable data.'));
			const send = (message: HeatmapLinesRequest, transfer: Transferable[] = []) =>
				worker.postMessage(message, transfer);
			send({ kind: 'lines-begin', sport: input.sport });
			let coords: number[] = [];
			let starts: number[] = [];
			const post = () => {
				if (!coords.length) return;
				const batch = Float64Array.from(coords);
				send({ kind: 'lines-add', coords: batch, starts }, [batch.buffer]);
				coords = [];
				starts = [];
			};
			for (const track of input.tracks) {
				for (const segment of track.segments) {
					starts.push(coords.length / 2);
					for (const point of segment.points) {
						coords.push(point.lat, point.lng);
						if (coords.length / 2 >= HEATMAP_BATCH_POINTS) post();
					}
				}
			}
			post();
			send({ kind: 'lines-end' });
		});
	} finally {
		worker.terminate();
	}
}
