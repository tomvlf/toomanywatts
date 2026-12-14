// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync
} from '../domain/terrain/analyze';
import type { KnownSegment } from '../domain/terrain/matchSegments';
import { memorySegmentRepository } from '../domain/ports';
import type { StoredSegment } from '../domain/terrain/rows';
import { SYNC_CHUNK, terrainInWorker } from './terrain-in-worker';
import type { WorkerLike } from './kept-worker';
import { assignClimbGroups, type GroupClimbsRequest } from '../domain/terrain/climbGroups';

/** A worker double that behaves like terrain.worker: it holds synced segments. */
function terrainWorkers() {
	const spawned: { messages: (AnalyzeRequest | KnownSegmentSync)[]; worker: WorkerLike }[] = [];
	const spawn = () => {
		const known = new Map<string, KnownSegment>();
		const messages: (AnalyzeRequest | KnownSegmentSync)[] = [];
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				const data = message as AnalyzeRequest | KnownSegmentSync;
				messages.push(data);
				if (data.kind === 'known-sync') {
					for (const id of data.remove) known.delete(id);
					for (const segment of data.add) known.set(segment.id, segment);
					return;
				}
				const reply =
					(data as unknown as GroupClimbsRequest).kind === 'group-climbs'
						? (() => {
								const request = data as unknown as GroupClimbsRequest;
								return { ok: true, value: [...assignClimbGroups(request.fresh, request.stored)] };
							})()
						: analyzeTrackTerrain(data.points, data.known ?? [...known.values()]);
				queueMicrotask(() => worker.onmessage?.(new MessageEvent('message', { data: reply })));
			},
			terminate: vi.fn()
		};
		spawned.push({ messages, worker });
		return worker;
	};
	return { spawn, spawned };
}

const path = Array.from({ length: 60 }, (_, i) => ({ lat: 51, lng: 4 + i * 0.0001 }));
const points = path.map((p, i) => ({ ...p, at: i * 1000, elevation: null }));
const segment = (id: string, offset = 0): StoredSegment => ({
	id,
	points: path.map((p) => ({ ...p, lat: p.lat + offset })),
	lengthM: 420,
	rides: [{ trackId: 'old', startedAt: 0, elapsedMs: null }]
});
const syncs = (messages: readonly (AnalyzeRequest | KnownSegmentSync)[]) =>
	messages.flatMap((m) =>
		m.kind === 'known-sync' ? [{ add: m.add.map(({ id }) => id), remove: m.remove }] : []
	);
const matchIds = (result: Awaited<ReturnType<ReturnType<typeof terrainInWorker>>>) =>
	result.ok ? result.value.matches.map(({ id }) => id) : result.error;

it('sends the stored segments once and then only the new ones, from one worker', async () => {
	const segments = memorySegmentRepository([segment('near'), segment('far', 1)]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ segments, spawn });
	expect(matchIds(await compute({ kind: 'analyze', points }))).toEqual(['near']);
	await segments.save(segment('added'));
	expect(matchIds(await compute({ kind: 'analyze', points }))).toEqual(['near', 'added']);
	expect(spawned).toHaveLength(1);
	const [first, second, ...rest] = syncs(spawned[0].messages);
	expect(first).toEqual({ add: ['near', 'far'], remove: [] });
	expect(second).toEqual({ add: ['added'], remove: [] });
	expect(rest).toEqual([]);
	// Only geometry crosses: ride history stays on the main thread.
	const sent = spawned[0].messages[0] as KnownSegmentSync;
	expect(Object.keys(sent.add[0])).toEqual(['id', 'points']);
	// Each analysis carries only its own track.
	expect(spawned[0].messages.filter((m) => m.kind === 'analyze')).toEqual([
		{ kind: 'analyze', points },
		{ kind: 'analyze', points }
	]);
});

it('forgets segments that left storage and sends large histories in chunks', async () => {
	const many = Array.from({ length: SYNC_CHUNK + 3 }, (_, i) => segment(`s-${i}`, 1 + i));
	const segments = memorySegmentRepository([segment('gone'), ...many]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ segments, spawn });
	expect(matchIds(await compute({ kind: 'analyze', points }))).toEqual(['gone']);
	expect(syncs(spawned[0].messages).map(({ add }) => add.length)).toEqual([SYNC_CHUNK, 4]);
	// Storage replaced under the worker, as a restore would: the stale segment is removed.
	const rest = memorySegmentRepository(many);
	segments.ids = rest.ids;
	expect(matchIds(await compute({ kind: 'analyze', points }))).toEqual([]);
	expect(syncs(spawned[0].messages).at(-1)).toEqual({ add: [], remove: ['gone'] });
});

it('starts over from storage after a crash instead of trusting a partial set', async () => {
	const segments = memorySegmentRepository([segment('near')]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ segments, spawn });
	await compute({ kind: 'analyze', points });
	// The worker dies while it analyzes the next track.
	spawned[0].worker.postMessage = () =>
		queueMicrotask(() => spawned[0].worker.onerror?.(new Event('error') as ErrorEvent));
	expect(await compute({ kind: 'analyze', points })).toEqual({
		ok: false,
		error: 'The terrain worker failed.'
	});
	expect(matchIds(await compute({ kind: 'analyze', points }))).toEqual(['near']);
	expect(spawned).toHaveLength(2);
	expect(syncs(spawned[1].messages)).toEqual([{ add: ['near'], remove: [] }]);
});

it('reports unreadable storage, closes the worker, and runs one job at a time', async () => {
	const segments = memorySegmentRepository([segment('near')]);
	const { spawn, spawned } = terrainWorkers();
	let fail = true;
	const compute = terrainInWorker({
		segments: {
			ids: async () => {
				if (fail) throw new Error('Storage is unavailable.');
				return segments.ids();
			},
			get: (id) => segments.get(id)
		},
		spawn
	});
	expect(await compute({ kind: 'analyze', points })).toEqual({
		ok: false,
		error: 'Cannot read the stored segments: Error: Storage is unavailable.'
	});
	expect(spawned[0].worker.terminate).toHaveBeenCalled();
	fail = false;
	const both = await Promise.all([
		compute({ kind: 'analyze', points }),
		compute({ kind: 'analyze', points })
	]);
	expect(both.map(matchIds)).toEqual([['near'], ['near']]);
	// The second job synced nothing new: the first had already sent the segment.
	expect(syncs(spawned[1].messages)).toEqual([{ add: ['near'], remove: [] }]);
});

it('groups climbs in the same kept worker without resending segments', async () => {
	const segments = memorySegmentRepository([segment('near')]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ segments, spawn });
	const [analyzed, grouped] = await Promise.all([
		compute({ kind: 'analyze', points }),
		compute.group({
			fresh: [{ id: 'new', polyline: path }],
			stored: [{ id: 'old', polyline: path, groupId: 'hill' }]
		})
	]);
	expect(matchIds(analyzed)).toEqual(['near']);
	expect(grouped).toEqual({ ok: true, value: [['new', 'hill']] });
	expect(spawned).toHaveLength(1);
	expect(spawned[0].messages.map((m) => m.kind)).toEqual(['known-sync', 'analyze', 'group-climbs']);
});
