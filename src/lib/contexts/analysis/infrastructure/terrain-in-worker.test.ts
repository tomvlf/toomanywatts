// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync,
	type TrackAnalysis
} from '../domain/terrain/analyze';
import type { KnownSegment } from '../domain/terrain/matchSegments';
import { memoryClimbRepository, memorySegmentRepository } from '../domain/ports';
import type { KnownClimbSync } from '../domain/terrain/climbGroups';
import type { StoredClimb, StoredSegment } from '../domain/terrain/rows';
import { SYNC_CHUNK, terrainInWorker } from './terrain-in-worker';
import type { WorkerLike } from './kept-worker';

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
				if ((data as { kind: string }).kind === 'climb-sync') return;
				if (data.kind === 'known-sync') {
					for (const id of data.remove) known.delete(id);
					for (const segment of data.add) known.set(segment.id, segment);
					return;
				}
				const reply = analyzeTrackTerrain(data.points, data.known ?? [...known.values()]);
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

const storedClimb = (id: string, trackId: string, groupId?: string): StoredClimb => ({
	id,
	trackId,
	...(groupId ? { groupId } : {}),
	elapsedMs: 60_000,
	startIdx: 0,
	endIdx: 59,
	startM: 0,
	endM: 420,
	lengthM: 420,
	gain: 20,
	loss: 0,
	avgGrade: 5,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.1,
	category: null,
	polyline: path
});

it('sends stored climbs once, then only new ones, and resends a re-analyzed track’s', async () => {
	const segments = memorySegmentRepository();
	const climbs = memoryClimbRepository([
		storedClimb('a:0-59', 'a', 'g'),
		storedClimb('b:0-59', 'b')
	]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ segments, climbs, spawn });
	await compute({ kind: 'analyze', points, trackId: 'a' });
	await climbs.replaceForTrack('c', [storedClimb('c:0-59', 'c')]);
	await compute({ kind: 'analyze', points, trackId: 'c' });
	await compute({ kind: 'analyze', points, trackId: 'd' });
	const climbSyncs = spawned[0].messages
		.map((m) => m as unknown as KnownClimbSync)
		.filter((m) => m.kind === 'climb-sync')
		.map((m) => ({ add: m.add.map(({ id }) => id), remove: m.remove }));
	expect(climbSyncs).toEqual([
		{ add: ['a:0-59', 'b:0-59'], remove: [] },
		// Track a was analyzed: its rows may have changed, so they are sent again.
		{ add: [], remove: ['a:0-59'] },
		{ add: ['a:0-59', 'c:0-59'], remove: [] },
		{ add: [], remove: ['c:0-59'] },
		{ add: ['c:0-59'], remove: [] }
	]);
	// Only the shape and group cross, never times or other stats.
	const first = spawned[0].messages.find(
		(m) => (m as { kind: string }).kind === 'climb-sync'
	) as unknown as KnownClimbSync;
	expect(first.add[0]).toEqual({
		id: 'a:0-59',
		trackId: 'a',
		groupId: 'g',
		gain: 20,
		polyline: path
	});
});

it('rebuilds the worker from stored group IDs after a bridge merges climbs', async () => {
	const climbs = memoryClimbRepository([
		storedClimb('a:0-59', 'a', 'group-a'),
		storedClimb('b:0-59', 'b', 'group-b')
	]);
	const workers: {
		worker: WorkerLike;
		messages: (AnalyzeRequest | KnownSegmentSync | KnownClimbSync)[];
	}[] = [];
	const spawn = () => {
		const messages: (AnalyzeRequest | KnownSegmentSync | KnownClimbSync)[] = [];
		const generation = workers.length;
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				const data = message as AnalyzeRequest | KnownSegmentSync | KnownClimbSync;
				messages.push(data);
				if (data.kind !== 'analyze') return;
				const value: TrackAnalysis = {
					climbs: [],
					spans: [],
					matches: [],
					climbGroups: [],
					climbGroupMerges: generation === 0 ? [{ from: 'group-b', to: 'group-a' }] : []
				};
				queueMicrotask(() =>
					worker.onmessage?.(new MessageEvent('message', { data: { ok: true, value } }))
				);
			},
			terminate: vi.fn()
		};
		workers.push({ worker, messages });
		return worker;
	};
	const compute = terrainInWorker({ segments: memorySegmentRepository(), climbs, spawn });

	const first = await compute({ kind: 'analyze', points });
	expect(first.ok && first.value.climbGroupMerges).toEqual([{ from: 'group-b', to: 'group-a' }]);
	expect(workers[0].worker.terminate).toHaveBeenCalledOnce();
	expect(await climbs.replaceForTrack('bridge', [], [{ from: 'group-b', to: 'group-a' }])).toEqual({
		ok: true,
		value: undefined
	});

	await compute({ kind: 'analyze', points });
	const synced = workers[1].messages.find(
		(message): message is KnownClimbSync => message.kind === 'climb-sync'
	);
	expect(synced?.add.map(({ groupId }) => groupId)).toEqual(['group-a', 'group-a']);
});
