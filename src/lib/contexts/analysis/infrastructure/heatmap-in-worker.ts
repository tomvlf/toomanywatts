// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the heatmap in the background, so the page stays smooth.
 */

import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { err, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { HeatmapMaps, HeatmapOverviewRequest } from '../domain/terrain/heatmap-overview';

/** Fixes per worker message: large enough for throughput, bounded for low-power phones. */
export const HEATMAP_BATCH_POINTS = 10_000;

/** One track's stored lines and its month; tracks come oldest first, undated last. */
type DatedLines = TrackLines & Readonly<{ month: number | null }>;

/**
 * Build one sport's overview and street detail in a fresh heatmap worker. The lines cross as
 * stored polyline text and are decoded only there. A batch closes once it holds
 * HEATMAP_BATCH_POINTS fixes and never splits a track, so the worker can skip a track with a
 * corrupt line whole.
 */
export async function buildHeatmapOverviewInWorker(input: {
	/** The sport. */
	sport: SportId;
	/** The lines with their months. */
	tracks: readonly DatedLines[];
}): Promise<Result<HeatmapMaps>> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/heatmap-overview.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the heatmap worker: ${String(error)}`);
	}
	try {
		return await new Promise<Result<HeatmapMaps>>((resolve) => {
			worker.onmessage = ({ data }: MessageEvent<Result<HeatmapMaps>>) => resolve(data);
			worker.onerror = (event) => {
				event.preventDefault();
				resolve(err(event.message || 'The heatmap worker failed.'));
			};
			worker.onmessageerror = () => resolve(err('The heatmap worker returned unreadable data.'));
			/** Sends a message to the worker. */
			const send = (message: HeatmapOverviewRequest) => worker.postMessage(message);
			let batch: { month: number | null; segments: readonly string[] }[] = [];
			let fixes = 0;
			/** Sends the tracks gathered so far. */
			const flush = () => {
				if (batch.length) send({ kind: 'overview-add', tracks: batch });
				batch = [];
				fixes = 0;
			};
			send({ kind: 'overview-begin', sport: input.sport });
			for (const { month, segments, fixes: count } of input.tracks) {
				batch.push({ month, segments });
				fixes += count;
				if (fixes >= HEATMAP_BATCH_POINTS) flush();
			}
			flush();
			send({ kind: 'overview-end' });
		});
	} finally {
		worker.terminate();
	}
}
