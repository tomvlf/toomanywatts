// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import type { Result } from '$lib/shared-kernel/types';
import type { AnalyzeRequest, KnownSegmentSync } from '../../domain/terrain/analyze';
import type { HeatmapLineIndex, HeatmapLinesRequest } from '../../domain/terrain/heatmap-lines';
import type { KnownClimbSync } from '../../domain/terrain/climbGroups';
import { rampElevation, trackAlongLatitude } from '../../domain/terrain/__fixtures__/tracks';

/** Fresh module state per test: the worker keeps the active line build between messages. */
async function loadWorker() {
	vi.resetModules();
	await import('./terrain.worker');
}

type Replies = { postMessage: ReturnType<typeof vi.fn> };

function replies(scope: Replies) {
	return scope.postMessage.mock.calls.map(([value]) => value as Result<HeatmapLineIndex>);
}

function send(payload: HeatmapLinesRequest) {
	(
		self as unknown as {
			onmessage: (event: MessageEvent<HeatmapLinesRequest>) => void;
		}
	).onmessage(new MessageEvent('message', { data: payload }));
}

/** An east-west street of `n` fixes as lat,lng pairs. */
const street = (n: number) =>
	Float64Array.from(Array.from({ length: n }, (_, i) => [50.85, 4.35 + i * 0.000114]).flat());

beforeEach(() => {
	vi.stubGlobal('self', { postMessage: vi.fn() });
});

it('builds a line index from streamed batches and replies once at the end', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	const coords = street(40);
	send({ kind: 'lines-begin', sport: 'ride' });
	send({ kind: 'lines-add', coords: coords.slice(0, 40), starts: [0] });
	send({ kind: 'lines-add', coords: coords.slice(40), starts: [] });
	// Batches produce no reply; storage stays on the calling thread.
	expect(scope.postMessage).not.toHaveBeenCalled();
	send({ kind: 'lines-end' });
	const [reply] = replies(scope);
	if (!reply.ok) throw Error(reply.error);
	expect(reply.value.fixes).toBe(40);
	expect(reply.value.bands.every((band) => band.buckets.length > 0)).toBe(true);
	// The buffers move back to the page instead of being copied.
	const transfer = (scope.postMessage.mock.calls[0][1] as { transfer: ArrayBuffer[] }).transfer;
	expect(transfer.length).toBeGreaterThan(0);
});

it('reports a rejected begin once at the end, then starts the next build clean', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-begin', sport: 'swim' });
	send({ kind: 'lines-add', coords: street(5), starts: [0] });
	send({ kind: 'lines-end' });
	expect(replies(scope)).toEqual([{ ok: false, error: expect.any(String) }]);
	send({ kind: 'lines-begin', sport: 'ride' });
	send({ kind: 'lines-add', coords: street(5), starts: [0] });
	send({ kind: 'lines-end' });
	expect(replies(scope)[1]).toMatchObject({ ok: true, value: { fixes: 5 } });
});

it('refuses to finish a build that never began instead of faking an empty map', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-add', coords: street(5), starts: [0] });
	send({ kind: 'lines-end' });
	expect(replies(scope)).toEqual([{ ok: false, error: 'No line index build to finish.' }]);
});

it('answers analyze requests with the terrain result, never storage', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	(
		self as unknown as {
			onmessage: (event: MessageEvent<AnalyzeRequest>) => void;
		}
	).onmessage(new MessageEvent('message', { data: { kind: 'analyze', points: [], known: [] } }));
	expect(replies(scope)).toEqual([
		{
			ok: true,
			value: { climbs: [], spans: [], matches: [], climbGroups: [], climbGroupMerges: [] }
		}
	]);
});

it('matches against the segments synced earlier when a request brings none', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	const post = (data: AnalyzeRequest | KnownSegmentSync) =>
		(
			self as unknown as {
				onmessage: (event: MessageEvent<AnalyzeRequest | KnownSegmentSync>) => void;
			}
		).onmessage(new MessageEvent('message', { data }));
	const path = Array.from({ length: 60 }, (_, i) => ({ lat: 51, lng: 4 + i * 0.0001 }));
	const points = path.map((p, i) => ({ ...p, at: i * 1000, elevation: null }));
	post({ kind: 'known-sync', add: [{ id: 'seg-1', points: path }], remove: [] });
	// A sync is silent; only the analysis answers.
	expect(scope.postMessage).not.toHaveBeenCalled();
	post({ kind: 'analyze', points });
	post({ kind: 'known-sync', add: [], remove: ['seg-1'] });
	post({ kind: 'analyze', points });
	// A request's own list still wins over the synced set.
	post({ kind: 'analyze', points, known: [{ id: 'own', points: path }] });
	const matched = scope.postMessage.mock.calls.map(
		([reply]) =>
			(reply as Result<{ matches: { id: string }[] }>).ok &&
			(reply as { value: { matches: { id: string }[] } }).value.matches.map((m) => m.id)
	);
	expect(matched).toEqual([['seg-1'], [], ['own']]);
});

it('groups a ride’s climbs against the climbs synced earlier, skipping its own track', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	const post = (data: AnalyzeRequest | KnownClimbSync) =>
		(
			self as unknown as {
				onmessage: (event: MessageEvent<AnalyzeRequest | KnownClimbSync>) => void;
			}
		).onmessage(new MessageEvent('message', { data }));
	const terrain = trackAlongLatitude({
		spacingM: 10,
		count: 200,
		lat: 51,
		elevation: rampElevation({ leadInM: 300, climbM: 1_500, gradePercent: 6 })
	});
	const points = terrain.map((p, i) => ({ ...p, at: i * 1000 }));
	const polyline = terrain.slice(30, 181).map(({ lat, lng }) => ({ lat, lng }));
	post({ kind: 'climb-sync', add: [{ id: 'old', trackId: 'earlier', groupId: 'g', polyline }], remove: [] });
	expect(scope.postMessage).not.toHaveBeenCalled();
	post({ kind: 'analyze', points, trackId: 'new' });
	post({ kind: 'analyze', points, trackId: 'earlier' });
	const groups = scope.postMessage.mock.calls.map(
		([reply]) => (reply as { value: { climbGroups: unknown[] } }).value.climbGroups
	);
	expect(groups).toEqual([[{ group: 'g' }], [null]]);
});
