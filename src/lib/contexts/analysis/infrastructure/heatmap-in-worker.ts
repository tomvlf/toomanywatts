// SPDX-License-Identifier: Apache-2.0
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { err, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { HeatmapLineIndex, HeatmapLinesRequest } from '../domain/terrain/heatmap-lines';
import type { HeatmapMaps, HeatmapOverviewRequest } from '../domain/terrain/heatmap-overview';

/** Fixes per worker message: large enough for throughput, bounded for low-power phones. */
export const HEATMAP_BATCH_POINTS = 10_000;

/**
 * Send one sport's stored lines to the heatmap worker in batches and get the line index
 * back with its buffers transferred.
 */
export function buildHeatmapLinesInWorker(input: {
	sport: SportId;
	tracks: readonly TrackLines[];
}): Promise<Result<HeatmapLineIndex>> {
	return buildInWorker<TrackLines, HeatmapLinesRequest, HeatmapLineIndex>(input.tracks, {
		begin: { kind: 'lines-begin', sport: input.sport },
		add: (tracks) => ({ kind: 'lines-add', tracks: tracks.map((track) => track.segments) }),
		end: { kind: 'lines-end' }
	});
}

/** The same for the overview the page opens with and its street detail; tracks come oldest first, undated last. */
export function buildHeatmapOverviewInWorker(input: {
	sport: SportId;
	tracks: readonly (TrackLines & Readonly<{ month: number | null }>)[];
}): Promise<Result<HeatmapMaps>> {
	return buildInWorker<(typeof input.tracks)[number], HeatmapOverviewRequest, HeatmapMaps>(
		input.tracks,
		{
			begin: { kind: 'overview-begin', sport: input.sport },
			add: (tracks) => ({
				kind: 'overview-add',
				tracks: tracks.map(({ month, segments }) => ({ month, segments }))
			}),
			end: { kind: 'overview-end' }
		}
	);
}

/**
 * Run one build in a fresh heatmap worker. The lines cross as stored polyline text and are
 * decoded only there. A batch closes once it holds HEATMAP_BATCH_POINTS fixes and never
 * splits a track, so the worker can skip a track with a corrupt line whole.
 */
async function buildInWorker<Item extends TrackLines, Request, Value>(
	tracks: readonly Item[],
	messages: { begin: Request; add: (tracks: Item[]) => Request; end: Request }
): Promise<Result<Value>> {
	let worker: Worker;
	try {
		worker = new Worker(new URL('./workers/heatmap-lines.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch (error) {
		return err(`Cannot start the heatmap worker: ${String(error)}`);
	}
	try {
		return await new Promise<Result<Value>>((resolve) => {
			worker.onmessage = ({ data }: MessageEvent<Result<Value>>) => resolve(data);
			worker.onerror = (event) => {
				event.preventDefault();
				resolve(err(event.message || 'The heatmap worker failed.'));
			};
			worker.onmessageerror = () => resolve(err('The heatmap worker returned unreadable data.'));
			const send = (message: Request) => worker.postMessage(message);
			send(messages.begin);
			let batch: Item[] = [];
			let fixes = 0;
			for (const track of tracks) {
				batch.push(track);
				fixes += track.fixes;
				if (fixes < HEATMAP_BATCH_POINTS) continue;
				send(messages.add(batch));
				batch = [];
				fixes = 0;
			}
			if (batch.length) send(messages.add(batch));
			send(messages.end);
		});
	} finally {
		worker.terminate();
	}
}
