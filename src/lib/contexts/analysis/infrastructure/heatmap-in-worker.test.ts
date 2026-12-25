// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { HeatmapOverviewRequest } from '../domain/terrain/heatmap-overview';
import { buildHeatmapOverviewInWorker, HEATMAP_BATCH_POINTS } from './heatmap-in-worker';

afterEach(() => {
	vi.unstubAllGlobals();
});

/** One dated track of so many fixes; its lines cross as they are, whatever they say. */
const track = (id: string, fixes: number, month: number | null = 24_288) => ({
	id,
	sport: 'ride',
	fixes,
	segments: [`${id} out`, `${id} back`],
	month
});

/** A worker that keeps what it is sent and answers the end in its own way. */
function stubWorker(answer: (worker: FakeWorker) => void) {
	const posted: HeatmapOverviewRequest[] = [];
	const urls: string[] = [];
	const terminate = vi.fn();
	vi.stubGlobal(
		'Worker',
		class extends FakeWorker {
			terminate = terminate;
			constructor(url: URL) {
				super();
				urls.push(url.pathname);
			}
			postMessage(message: HeatmapOverviewRequest) {
				posted.push(message);
				if (message.kind === 'overview-end') queueMicrotask(() => answer(this));
			}
		}
	);
	return { posted, urls, terminate };
}
class FakeWorker {
	onmessage: ((event: MessageEvent) => void) | null = null;
	onerror: ((event: ErrorEvent) => void) | null = null;
	onmessageerror: ((event: MessageEvent) => void) | null = null;
}
const built = { ok: true, value: 'built' };
const reply = (worker: FakeWorker) =>
	worker.onmessage?.(new MessageEvent('message', { data: built }));

it('sends each track as its stored lines with its month, and stops the worker after', async () => {
	const { posted, urls, terminate } = stubWorker(reply);
	const [a, b] = [track('a', 50), track('b', 10, null)];
	expect(await buildHeatmapOverviewInWorker({ sport: 'ride', tracks: [a, b] })).toEqual(built);
	expect(urls).toEqual([expect.stringMatching(/\/heatmap-overview\.codec\.worker\.ts$/)]);
	expect(posted).toEqual([
		{ kind: 'overview-begin', sport: 'ride' },
		{
			kind: 'overview-add',
			tracks: [
				{ month: 24_288, segments: a.segments },
				{ month: null, segments: b.segments }
			]
		},
		{ kind: 'overview-end' }
	]);
	expect(terminate).toHaveBeenCalledTimes(1);
});

it('bounds every batch by fixes and never splits a track', async () => {
	const { posted } = stubWorker(reply);
	const half = HEATMAP_BATCH_POINTS / 2 + 1;
	const tracks = ['a', 'b', 'c'].map((id) => track(id, half));
	await buildHeatmapOverviewInWorker({ sport: 'ride', tracks });
	const batches = posted.flatMap((message) =>
		message.kind === 'overview-add' ? [message.tracks.map(({ segments }) => segments[0])] : []
	);
	expect(batches).toEqual([['a out', 'b out'], ['c out']]);
});

it('sends no empty batch', async () => {
	const { posted } = stubWorker(reply);
	await buildHeatmapOverviewInWorker({
		sport: 'ride',
		tracks: [track('a', HEATMAP_BATCH_POINTS)]
	});
	await buildHeatmapOverviewInWorker({ sport: 'run', tracks: [] });
	expect(posted.map(({ kind }) => kind)).toEqual([
		'overview-begin',
		'overview-add',
		'overview-end',
		'overview-begin',
		'overview-end'
	]);
});

it('reports a crashed worker and an unreadable answer instead of hanging', async () => {
	const { terminate } = stubWorker((worker) => worker.onerror?.(new Event('error') as ErrorEvent));
	expect(await buildHeatmapOverviewInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'The heatmap worker failed.'
	});
	expect(terminate).toHaveBeenCalledTimes(1);
	stubWorker((worker) => worker.onmessageerror?.(new MessageEvent('messageerror')));
	expect(await buildHeatmapOverviewInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'The heatmap worker returned unreadable data.'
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
	expect(await buildHeatmapOverviewInWorker({ sport: 'ride', tracks: [] })).toEqual({
		ok: false,
		error: 'Cannot start the heatmap worker: Error: no workers'
	});
});
