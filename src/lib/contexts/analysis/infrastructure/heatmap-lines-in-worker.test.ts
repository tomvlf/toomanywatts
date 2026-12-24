// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { decodePolyline, encodePolyline } from '$lib/formats/polyline';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import {
	buildHeatmapLineIndex,
	createHeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../domain/terrain/heatmap-lines';
import {
	buildHeatmapLinesInWorker,
	buildHeatmapOverviewInWorker,
	HEATMAP_BATCH_POINTS
} from './heatmap-in-worker';

afterEach(() => {
	vi.unstubAllGlobals();
});

/** One stored line of `count` fixes heading east about 8 m per fix. */
const line = (count: number, lat = 50.85) =>
	encodePolyline(Array.from({ length: count }, (_, i) => ({ lat, lng: 4.35 + i * 0.000114 })));

/** One track with one stored line per fix count, each a little further north. */
const track = (id: string, ...segments: number[]): TrackLines => ({
	id,
	sport: 'ride',
	fixes: segments.reduce((sum, count) => sum + count, 0),
	segments: segments.map((count, s) => line(count, 50.85 + s * 0.01))
});

const coords = (poly: string) => {
	const points = decodePolyline(poly);
	if (!points.ok) throw Error(points.error);
	return points.value.flatMap((p) => [p.lat, p.lng]);
};

/**
 * Worker double that decodes the posted lines and runs the real domain builder, so the
 * test checks the stream the adapter sends, not a canned reply.
 */
function stubLineWorker() {
	const posted: HeatmapLinesRequest[] = [];
	const urls: string[] = [];
	const terminate = vi.fn();
	class FakeLinesWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: ((event: MessageEvent) => void) | null = null;
		builder = createHeatmapLineBuilder({ sport: 'ride' });
		constructor(url: URL) {
			urls.push(url.pathname);
		}
		terminate() {
			terminate();
		}
		postMessage(message: HeatmapLinesRequest) {
			posted.push(message);
			if (!this.builder.ok) throw Error(this.builder.error);
			if (message.kind === 'lines-add')
				for (const segments of message.tracks)
					for (const poly of segments) this.builder.value.add(coords(poly), [0]);
			if (message.kind === 'lines-end') {
				const data = this.builder.value.finish();
				queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data })));
			}
		}
	}
	vi.stubGlobal('Worker', FakeLinesWorker);
	return { posted, urls, terminate };
}

it('sends each track as its stored lines to the codec worker and returns the index', async () => {
	const { posted, urls, terminate } = stubLineWorker();
	const ride = track('t', 30, 20);
	const result = await buildHeatmapLinesInWorker({ sport: 'ride', tracks: [ride] });
	if (!result.ok) throw Error(result.error);
	expect(urls).toEqual([expect.stringMatching(/\/heatmap-lines\.codec\.worker\.ts$/)]);
	expect(posted).toEqual([
		{ kind: 'lines-begin', sport: 'ride' },
		{ kind: 'lines-add', tracks: [ride.segments] },
		{ kind: 'lines-end' }
	]);
	expect(result.value.fixes).toBe(50);
	// Two segments, never joined across the jump between them.
	expect(result).toEqual(buildHeatmapLineIndex({ sport: 'ride' }, ride.segments.map(coords)));
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('bounds every batch by fixes and never splits a track', async () => {
	const { posted } = stubLineWorker();
	const half = HEATMAP_BATCH_POINTS / 2 + 1;
	const tracks = [track('a', half), track('b', half), track('c', half)];
	const result = await buildHeatmapLinesInWorker({ sport: 'ride', tracks });
	if (!result.ok) throw Error(result.error);
	const batches = posted.flatMap((message) =>
		message.kind === 'lines-add' ? [message.tracks] : []
	);
	expect(batches).toEqual([[tracks[0].segments, tracks[1].segments], [tracks[2].segments]]);
	expect(result.value.fixes).toBe(half * 3);
});

it('reports a crashed worker instead of hanging', async () => {
	class Crashing {
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessage = null;
		onmessageerror = null;
		terminate() {}
		postMessage(message: HeatmapLinesRequest) {
			if (message.kind === 'lines-end')
				queueMicrotask(() => this.onerror?.(new Event('error') as ErrorEvent));
		}
	}
	vi.stubGlobal('Worker', Crashing);
	expect(await buildHeatmapLinesInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'The heatmap worker failed.'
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
		error: 'Cannot start the heatmap worker: Error: no workers'
	});
});

it('sends an overview build its months in the same bounded batches', async () => {
	const posted: unknown[] = [];
	class FakeWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		terminate() {}
		postMessage(message: { kind: string }) {
			posted.push(message);
			if (message.kind === 'overview-end')
				queueMicrotask(() =>
					this.onmessage?.(new MessageEvent('message', { data: { ok: true, value: 'built' } }))
				);
		}
	}
	vi.stubGlobal('Worker', FakeWorker);
	const a = { ...track('a', HEATMAP_BATCH_POINTS), month: 24_288 };
	const b = { ...track('b', 10), month: null };
	expect(await buildHeatmapOverviewInWorker({ sport: 'ride', tracks: [a, b] })).toEqual({
		ok: true,
		value: 'built'
	});
	expect(posted).toEqual([
		{ kind: 'overview-begin', sport: 'ride' },
		{ kind: 'overview-add', tracks: [{ month: 24_288, segments: a.segments }] },
		{ kind: 'overview-add', tracks: [{ month: null, segments: b.segments }] },
		{ kind: 'overview-end' }
	]);
});
