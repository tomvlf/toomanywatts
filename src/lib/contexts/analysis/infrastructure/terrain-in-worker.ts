// SPDX-License-Identifier: Apache-2.0
import { err, type ID, type Result } from '$lib/shared-kernel/types';
import type { SegmentRepository } from '../domain/ports';
import type { KnownSegment } from '../domain/terrain/matchSegments';
import type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
import type { ClimbGrouping } from '../domain/terrain/climbGroups';
import { keptWorker, type WorkerLike } from './kept-worker';

/** Segments per sync message: each post stays a short main-thread task. */
export const SYNC_CHUNK = 50;
/** A worker idle this long (ms) is closed; the next job syncs a new one from storage. */
export const TERRAIN_IDLE_MS = 15_000;

/** One track's analysis against the stored segments this adapter supplies itself. */
export type TerrainJob = ((
	request: Omit<AnalyzeRequest, 'known'>
) => Promise<Result<TrackAnalysis>>) &
	Readonly<{
		/** Group a track's new climbs in the same worker, queued behind its analysis. */
		group: ClimbGrouping;
	}>;

const spawnTerrainWorker = (): WorkerLike =>
	new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), { type: 'module' });

/**
 * Terrain analysis off the UI thread against every stored segment, through one worker
 * kept for consecutive jobs. The worker holds the known segments: before each job only
 * the IDs are read, and only segments it has not seen cross to it (all of them once per
 * new worker), so a long history is neither re-read nor re-copied for every track.
 * Jobs run one at a time; any failure closes the worker so the next job starts from
 * storage again rather than from a partly synced set.
 */
export function terrainInWorker(deps: {
	segments: Pick<SegmentRepository, 'ids' | 'get'>;
	spawn?: () => WorkerLike;
	idleMs?: number;
}): TerrainJob {
	const worker = keptWorker<unknown>({
		spawn: deps.spawn ?? spawnTerrainWorker,
		idleMs: deps.idleMs ?? TERRAIN_IDLE_MS,
		failure: 'The terrain worker failed.',
		name: 'terrain worker'
	});
	/** Segment IDs the running worker holds. */
	let held = new Set<ID>();
	let queue: Promise<unknown> = Promise.resolve();

	async function sync(): Promise<Result<void>> {
		const started = worker.ensure();
		if (!started.ok) return started;
		if (started.value) held = new Set();
		const stored = await deps.segments.ids();
		const current = new Set(stored);
		const remove = [...held].filter((id) => !current.has(id));
		const missing = stored.filter((id) => !held.has(id));
		if (remove.length) {
			const sent = worker.send({ kind: 'known-sync', add: [], remove });
			if (!sent.ok) return sent;
			for (const id of remove) held.delete(id);
		}
		for (let from = 0; from < missing.length; from += SYNC_CHUNK) {
			const add: KnownSegment[] = [];
			for (const id of missing.slice(from, from + SYNC_CHUNK)) {
				const segment = await deps.segments.get(id);
				// Only the geometry crosses; ride history stays on this side.
				if (segment) add.push({ id: segment.id, points: segment.points });
			}
			const sent = worker.send({ kind: 'known-sync', add, remove: [] });
			if (!sent.ok) return sent;
			for (const { id } of add) held.add(id);
		}
		return { ok: true, value: undefined };
	}

	async function run(points: AnalyzeRequest['points']) {
		let synced: Result<void>;
		try {
			synced = await sync();
		} catch (error) {
			synced = err(`Cannot read the stored segments: ${String(error)}`);
		}
		if (!synced.ok) {
			worker.close();
			return synced;
		}
		// The worker's own Result, or the helper's honest transport failure.
		return (await worker.ask({ kind: 'analyze', points })) as Result<TrackAnalysis>;
	}

	/** One request at a time, so a grouping never interleaves with a segment sync. */
	function enqueue<T>(task: () => Promise<T>): Promise<T> {
		const next = queue.then(task);
		queue = next.catch(() => undefined);
		return next;
	}

	const group: ClimbGrouping = (request) =>
		enqueue(async () => {
			const started = worker.ensure();
			if (!started.ok) return started;
			if (started.value) held = new Set();
			const reply = await worker.ask({ kind: 'group-climbs', ...request });
			return reply as Awaited<ReturnType<ClimbGrouping>>;
		});

	return Object.assign(
		(request: Omit<AnalyzeRequest, 'known'>) => enqueue(() => run(request.points)),
		{
			group
		}
	);
}
