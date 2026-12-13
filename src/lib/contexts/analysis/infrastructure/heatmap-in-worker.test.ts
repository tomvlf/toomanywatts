// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { Result } from '$lib/shared-kernel/types';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type {
	HeatmapBuildRequest,
	HeatmapResult
} from '../domain/terrain/heatmap';
import { buildHeatmapInWorker, HEATMAP_BATCH_POINTS } from './heatmap-in-worker';

afterEach(() => {
	vi.unstubAllGlobals();
});

const track = (points: number): Track => ({
	id: 't',
	sport: 'ride',
	startedAt: 0,
	status: 'saved',
	segments: [
		{
			points: Array.from({ length: points }, (_, i) => ({
				lat: i * 0.0001,
				lng: 0,
				at: i * 1000,
				elevation: null,
				accuracy: null,
				speedMps: null,
				paused: false,
				grade: null
			}))
		}
	]
});

const reply: HeatmapResult = {
	total: 3,
	capped: false,
	cells: [{ gridKey: '0:0', count: 3, avgSpeed: null, bounds: { south: 0, west: 0, north: 0.01, east: 0.01 } }]
};

/** Worker double shape: the adapter only needs the callback slots and the post/terminate pair. */
type TerrainWorkerDouble = {
	onmessage: ((event: MessageEvent) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: ((event: MessageEvent) => void) | null;
	terminate(): void;
	postMessage(message: HeatmapBuildRequest): void;
};

/** Worker double: records the streamed messages and answers once at cells-end. */
function stubTerrainWorker(finish: (worker: TerrainWorkerDouble) => void) {
	const posted: HeatmapBuildRequest[] = [];
	const terminate = vi.fn();
	class FakeTerrainWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: ((event: MessageEvent) => void) | null = null;
		terminate() {
			terminate();
		}
		postMessage(message: HeatmapBuildRequest) {
			posted.push(message);
			if (message.kind === 'cells-end')
				queueMicrotask(() => finish(this));
		}
	}
	vi.stubGlobal('Worker', FakeTerrainWorker);
	return { posted, terminate };
}

it('streams the selection and fixes to the worker and resolves its reply', async () => {
	const { posted, terminate } = stubTerrainWorker((worker) =>
		worker.onmessage?.(new MessageEvent('message', { data: { ok: true, value: reply } }))
	);
	const result = await buildHeatmapInWorker({ sport: 'ride', resolution: 0.01, tracks: [track(3)] });
	expect(result).toEqual({ ok: true, value: reply });
	expect(posted.map((message) => message.kind)).toEqual(['cells-begin', 'cells-add', 'cells-end']);
	expect(posted[0]).toEqual({ kind: 'cells-begin', sport: 'ride', resolution: 0.01 });
	expect(posted[1]).toMatchObject({ kind: 'cells-add', points: { length: 3 } });
	// The adapter owns the worker for exactly one build.
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('bounds every batch, so a long track never posts one huge message', async () => {
	const { posted, terminate } = stubTerrainWorker((worker) =>
		worker.onmessage?.(
			new MessageEvent('message', { data: { ok: true, value: { ...reply, total: HEATMAP_BATCH_POINTS + 5 } } })
		)
	);
	const result = await buildHeatmapInWorker({
		sport: 'ride',
		resolution: 0.04,
		tracks: [track(HEATMAP_BATCH_POINTS + 5)]
	});
	expect(result.ok).toBe(true);
	expect(posted.map((message) => message.kind)).toEqual([
		'cells-begin',
		'cells-add',
		'cells-add',
		'cells-end'
	]);
	const batches = posted.filter((message) => message.kind === 'cells-add');
	expect(batches[0]).toMatchObject({ points: { length: HEATMAP_BATCH_POINTS } });
	expect(batches[1]).toMatchObject({ points: { length: 5 } });
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('reports a crashed worker through the command instead of hanging', async () => {
	const { terminate } = stubTerrainWorker((worker) =>
		worker.onerror?.(new Event('error') as ErrorEvent)
	);
	const result: Result<HeatmapResult> = await buildHeatmapInWorker({
		sport: 'ride',
		resolution: 0.01,
		tracks: [track(1)]
	});
	expect(result).toEqual({ ok: false, error: 'The terrain worker failed.' });
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('reports unreadable worker data instead of caching it', async () => {
	const { terminate } = stubTerrainWorker((worker) => worker.onmessageerror?.(new MessageEvent('messageerror')));
	const result: Result<HeatmapResult> = await buildHeatmapInWorker({
		sport: 'ride',
		resolution: 0.01,
		tracks: [track(1)]
	});
	expect(result).toEqual({ ok: false, error: 'The terrain worker returned unreadable data.' });
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('reports a spawn failure without touching the UI thread', async () => {
	vi.stubGlobal(
		'Worker',
		class {
			constructor() {
				throw new Error('no workers');
			}
		}
	);
	const result: Result<HeatmapResult> = await buildHeatmapInWorker({
		sport: 'ride',
		resolution: 0.01,
		tracks: []
	});
	expect(result).toEqual({ ok: false, error: 'Cannot start the terrain worker: Error: no workers' });
});
