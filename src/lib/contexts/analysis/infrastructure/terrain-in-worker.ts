// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds climbs in the background.
 */

import { err, type ID, type Result } from '$lib/shared-kernel/types';
import type { ClimbRepository } from '../domain/ports';
import type { KnownClimb } from '../domain/terrain/climbGroups';
import type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
import { keptWorker, type WorkerLike } from './kept-worker';

/** Climbs per sync message: each post stays a short main-thread task. */
export const SYNC_CHUNK = 50;
/** A worker idle this long (ms) is closed; the next job syncs a new one from storage. */
export const TERRAIN_IDLE_MS = 15_000;

/** One track's analysis against the stored climbs this adapter supplies itself. */
export type TerrainJob = (request: AnalyzeRequest) => Promise<Result<TrackAnalysis>>;

/** Starts the background worker. */
const spawnTerrainWorker = (): WorkerLike =>
	new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), { type: 'module' });

/**
 * Terrain analysis off the UI thread against every stored climb, through one worker
 * kept for consecutive jobs. The worker holds the known climbs: before each job only
 * the IDs are read, and only climbs it has not seen cross to it (all of them once per
 * new worker), so a long history is neither re-read nor re-copied for every track.
 * Jobs run one at a time; any failure closes the worker so the next job starts from
 * storage again rather than from a partly synced set.
 */
export function terrainInWorker(deps: {
	/** Stored climbs the worker groups new climbs against. */
	climbs: Pick<ClimbRepository, 'ids' | 'get'>;
	/** Starts the background worker; tests give their own. */
	spawn?: () => WorkerLike;
	/** Stop after this many milliseconds without work. */
	idleMs?: number;
}): TerrainJob {
	const worker = keptWorker<TrackAnalysis>({
		spawn: deps.spawn ?? spawnTerrainWorker,
		idleMs: deps.idleMs ?? TERRAIN_IDLE_MS,
		failure: 'The terrain worker failed.',
		name: 'terrain worker'
	});
	/** Climb IDs the running worker holds. */
	let held = new Set<ID>();
	let queue: Promise<unknown> = Promise.resolve();

	/** Gives the worker the climbs it does not hold yet and removes the ones that are gone. */
	async function sync(): Promise<Result<void>> {
		const started = worker.ensure();
		if (!started.ok) return started;
		if (started.value) held = new Set();
		const stored = await deps.climbs.ids();
		const current = new Set(stored);
		const remove = [...held].filter((id) => !current.has(id));
		const missing = stored.filter((id) => !held.has(id));
		if (remove.length) {
			const sent = worker.send({ kind: 'climb-sync', add: [], remove });
			if (!sent.ok) return sent;
			for (const id of remove) held.delete(id);
		}
		for (let from = 0; from < missing.length; from += SYNC_CHUNK) {
			const add: KnownClimb[] = [];
			for (const id of missing.slice(from, from + SYNC_CHUNK)) {
				const climb = await deps.climbs.get(id);
				if (climb)
					add.push({
						id: climb.id,
						trackId: climb.trackId,
						...(climb.groupId ? { groupId: climb.groupId } : {}),
						...(climb.faint ? { faint: true } : {}),
						gain: climb.gain,
						polyline: climb.polyline
					});
			}
			const sent = worker.send({ kind: 'climb-sync', add, remove: [] });
			if (!sent.ok) return sent;
			for (const { id } of add) held.add(id);
		}
		return { ok: true, value: undefined };
	}

	/**
	 * Climb IDs embed their fix indexes, so a re-analysis can store a row under an ID the
	 * worker already holds with an older group. Forget the analyzed track's climbs after
	 * its job, so the next sync sends their stored rows again.
	 */
	function forgetTrackClimbs(trackId: ID | undefined) {
		if (!trackId) return;
		const prefix = `${trackId}:`;
		const stale = [...held].filter((id) => id.startsWith(prefix));
		if (!stale.length) return;
		if (worker.send({ kind: 'climb-sync', add: [], remove: stale }).ok)
			for (const id of stale) held.delete(id);
	}

	/** Asks the worker for the climbs on a track. */
	async function run(points: AnalyzeRequest['points'], trackId?: ID) {
		let synced: Result<void>;
		try {
			synced = await sync();
		} catch (error) {
			synced = err(`Cannot read the stored climbs: ${String(error)}`);
		}
		if (!synced.ok) {
			worker.close();
			return synced;
		}
		// The worker's own Result, or the helper's honest transport failure.
		const result = await worker.ask({ kind: 'analyze', points, trackId });
		if (result.ok && result.value.climbGroupMerges.length) {
			// Its in-memory groups predate the persisted merge; rebuild from storage next job.
			worker.close();
			held.clear();
			return result;
		}
		forgetTrackClimbs(trackId);
		return result;
	}

	return (request) => {
		const next = queue.then(() => run(request.points, request.trackId));
		queue = next.catch(() => undefined);
		return next;
	};
}
