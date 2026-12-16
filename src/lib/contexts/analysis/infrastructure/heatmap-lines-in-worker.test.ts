// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import {
	buildHeatmapLineIndex,
	createHeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../domain/terrain/heatmap-lines';
import { buildHeatmapLinesInWorker, HEATMAP_BATCH_POINTS } from './heatmap-in-worker';

afterEach(() => {
	vi.unstubAllGlobals();
});

const fix = (lat: number, lng: number) => ({
	lat,
	lng,
	at: 0,
	elevation: null,
	accuracy: null,
	speedMps: null,
	paused: false,
	grade: null
});

/** One track with one segment per list of fixes, heading east about 8 m per fix. */
const track = (...segments: number[]): Track => ({
	id: 't',
	sport: 'ride',
	startedAt: 0,
	status: 'saved',
	segments: segments.map((count, s) => ({
		points: Array.from({ length: count }, (_, i) => fix(50.85 + s * 0.01, 4.35 + i * 0.000114))
	}))
});

/**
 * Worker double that runs the real domain builder on the posted messages, so the test
 * checks the stream the adapter sends, not a canned reply.
 */
function stubLineWorker() {
	const posted: HeatmapLinesRequest[] = [];
	const transfers: unknown[][] = [];
	const terminate = vi.fn();
	class FakeTerrainWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: ((event: MessageEvent) => void) | null = null;
		builder = createHeatmapLineBuilder({ sport: 'ride' });
		terminate() {
			terminate();
		}
		postMessage(message: HeatmapLinesRequest, transfer: unknown[] = []) {
			posted.push(message);
			transfers.push(transfer);
			if (!this.builder.ok) throw Error(this.builder.error);
			if (message.kind === 'lines-add') this.builder.value.add(message.coords, message.starts);
			if (message.kind === 'lines-end') {
				const data = this.builder.value.finish();
				queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data })));
			}
		}
	}
	vi.stubGlobal('Worker', FakeTerrainWorker);
	return { posted, transfers, terminate };
}

it('streams each GPS segment as its own polyline and returns the index', async () => {
	const { posted, terminate } = stubLineWorker();
	const result = await buildHeatmapLinesInWorker({ sport: 'ride', tracks: [track(30, 20)] });
	if (!result.ok) throw Error(result.error);
	expect(posted.map((message) => message.kind)).toEqual(['lines-begin', 'lines-add', 'lines-end']);
	expect(posted[1]).toMatchObject({ kind: 'lines-add', starts: [0, 30] });
	expect(result.value.fixes).toBe(50);
	// Two segments, never joined across the jump between them.
	const lines = (lat: number, n: number) =>
		Array.from({ length: n }, (_, i) => [lat, 4.35 + i * 0.000114]).flat();
	expect(result).toEqual(
		buildHeatmapLineIndex({ sport: 'ride' }, [lines(50.85, 30), lines(50.86, 20)])
	);
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('bounds every batch and keeps a polyline whole across batches', async () => {
	const { posted, transfers } = stubLineWorker();
	const result = await buildHeatmapLinesInWorker({
		sport: 'ride',
		tracks: [track(HEATMAP_BATCH_POINTS + 5)]
	});
	if (!result.ok) throw Error(result.error);
	const batches = posted.filter((message) => message.kind === 'lines-add');
	expect(batches).toHaveLength(2);
	expect(batches[0].coords).toHaveLength(HEATMAP_BATCH_POINTS * 2);
	expect(batches[0].starts).toEqual([0]);
	expect(batches[1].starts).toEqual([]);
	// Batches move to the worker instead of being copied.
	expect(transfers[1]).toHaveLength(1);
	expect(result.value.fixes).toBe(HEATMAP_BATCH_POINTS + 5);
});

it('reports a crashed worker instead of hanging', async () => {
	class Crashing {
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessage = null;
		onmessageerror = null;
		terminate() {}
		postMessage(message: HeatmapLinesRequest) {
			if (message.kind === 'lines-end') queueMicrotask(() => this.onerror?.(new Event('error') as ErrorEvent));
		}
	}
	vi.stubGlobal('Worker', Crashing);
	expect(await buildHeatmapLinesInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'The terrain worker failed.'
	});
});

it('reports a spawn failure', async () => {
	vi.stubGlobal(
		'Worker',
		class {
			constructor() {
				throw new Error('no workers');
			}
		}
	);
	expect(await buildHeatmapLinesInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'Cannot start the terrain worker: Error: no workers'
	});
});
