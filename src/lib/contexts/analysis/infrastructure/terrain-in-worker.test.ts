// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
import { memoryClimbRepository } from '../domain/memory';
import type { KnownClimbSync } from '../domain/terrain/climbGroups';
import type { StoredClimb } from '../domain/terrain/rows';
import { SYNC_CHUNK, terrainInWorker } from './terrain-in-worker';
import type { WorkerLike } from './kept-worker';

type Message = AnalyzeRequest | KnownClimbSync;
const nothing: TrackAnalysis = { climbs: [], climbGroups: [], climbGroupMerges: [] };

/** A worker double: it keeps every message and answers an analysis with nothing found. */
function terrainWorkers() {
	const spawned: { messages: Message[]; worker: WorkerLike }[] = [];
	const spawn = () => {
		const messages: Message[] = [];
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				const data = message as Message;
				messages.push(data);
				if (data.kind !== 'analyze') return;
				const reply = { ok: true, value: nothing };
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
const syncs = (messages: readonly Message[]) =>
	messages.flatMap((m) =>
		m.kind === 'climb-sync' ? [{ add: m.add.map(({ id }) => id), remove: m.remove }] : []
	);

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

it('forgets climbs that left storage and sends large histories in chunks', async () => {
	const many = Array.from({ length: SYNC_CHUNK + 3 }, (_, i) => storedClimb(`s:${i}`, 's'));
	const climbs = memoryClimbRepository([storedClimb('gone:0-59', 'gone'), ...many]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ climbs, spawn });
	await compute({ kind: 'analyze', points });
	expect(syncs(spawned[0].messages).map(({ add }) => add.length)).toEqual([SYNC_CHUNK, 4]);
	// Storage replaced under the worker, as a restore would: the stale climb is removed.
	climbs.ids = memoryClimbRepository(many).ids;
	await compute({ kind: 'analyze', points });
	expect(syncs(spawned[0].messages).at(-1)).toEqual({ add: [], remove: ['gone:0-59'] });
	expect(spawned).toHaveLength(1);
});

it('starts over from storage after a crash instead of trusting a partial set', async () => {
	const climbs = memoryClimbRepository([storedClimb('a:0-59', 'a')]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ climbs, spawn });
	await compute({ kind: 'analyze', points });
	// The worker dies while it analyzes the next track.
	spawned[0].worker.postMessage = () =>
		queueMicrotask(() => spawned[0].worker.onerror?.(new Event('error') as ErrorEvent));
	expect(await compute({ kind: 'analyze', points })).toEqual({
		ok: false,
		error: 'The terrain worker failed.'
	});
	expect(await compute({ kind: 'analyze', points })).toEqual({ ok: true, value: nothing });
	expect(spawned).toHaveLength(2);
	expect(syncs(spawned[1].messages)).toEqual([{ add: ['a:0-59'], remove: [] }]);
});

it('reports unreadable storage, closes the worker, and runs one job at a time', async () => {
	const climbs = memoryClimbRepository([storedClimb('a:0-59', 'a')]);
	const { spawn, spawned } = terrainWorkers();
	let fail = true;
	const compute = terrainInWorker({
		climbs: {
			ids: async () => {
				if (fail) throw new Error('Storage is unavailable.');
				return climbs.ids();
			},
			get: (id) => climbs.get(id)
		},
		spawn
	});
	expect(await compute({ kind: 'analyze', points })).toEqual({
		ok: false,
		error: 'Cannot read the stored climbs: Error: Storage is unavailable.'
	});
	expect(spawned[0].worker.terminate).toHaveBeenCalled();
	fail = false;
	await Promise.all([compute({ kind: 'analyze', points }), compute({ kind: 'analyze', points })]);
	// The second job synced nothing new: the first had already sent the climb.
	expect(spawned[1].messages.map((m) => m.kind)).toEqual(['climb-sync', 'analyze', 'analyze']);
});

it('sends stored climbs once, then only new ones, and resends a re-analyzed track’s', async () => {
	const climbs = memoryClimbRepository([
		storedClimb('a:0-59', 'a', 'g'),
		storedClimb('b:0-59', 'b')
	]);
	const { spawn, spawned } = terrainWorkers();
	const compute = terrainInWorker({ climbs, spawn });
	await compute({ kind: 'analyze', points, trackId: 'a' });
	await climbs.replaceForTrack('c', [storedClimb('c:0-59', 'c')]);
	await compute({ kind: 'analyze', points, trackId: 'c' });
	await compute({ kind: 'analyze', points, trackId: 'd' });
	expect(syncs(spawned[0].messages)).toEqual([
		{ add: ['a:0-59', 'b:0-59'], remove: [] },
		// Track a was analyzed: its rows may have changed, so they are sent again.
		{ add: [], remove: ['a:0-59'] },
		{ add: ['a:0-59', 'c:0-59'], remove: [] },
		{ add: [], remove: ['c:0-59'] },
		{ add: ['c:0-59'], remove: [] }
	]);
	// Only the shape and group cross, never times or other stats.
	const first = spawned[0].messages.find(
		(message): message is KnownClimbSync => message.kind === 'climb-sync'
	);
	expect(first?.add[0]).toEqual({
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
		messages: Message[];
	}[] = [];
	const spawn = () => {
		const messages: Message[] = [];
		const generation = workers.length;
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				const data = message as Message;
				messages.push(data);
				if (data.kind !== 'analyze') return;
				const value: TrackAnalysis = {
					climbs: [],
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
	const compute = terrainInWorker({ climbs, spawn });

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
