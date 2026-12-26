// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares a ride with the known climbs in the background.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { NamedClimbCatalogEntry, NamedClimbMatchCompute } from '../domain/ports';
import type { TerrainPoint } from '../domain/terrain/climbs';
import type { NamedClimbAttempt } from '../domain/terrain/namedClimbs';
import type { NamedClimbCatalogSync } from '../domain/terrain/namedClimbs';
import { keptWorker, type WorkerLike } from './kept-worker';

/** How many catalog entries one message to the named-climb worker carries. */
export const NAMED_SYNC_CHUNK = 50;
/** Close the named-climb worker after this long without a request. */
export const NAMED_IDLE_MS = 15_000;

/** Starts the background worker. */
const spawnNamedWorker = (): WorkerLike =>
	new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), { type: 'module' });

/** Keep named-catalog geometry in the terrain worker and post one match request at a time. */
export function namedClimbsInWorker(
	deps: {
		/** Starts the background worker; tests give their own. */
		spawn?: () => WorkerLike;
		/** Stop after this many milliseconds without work. */
		idleMs?: number;
	} = {}
): NamedClimbMatchCompute {
	const worker = keptWorker<readonly NamedClimbAttempt[]>({
		spawn: deps.spawn ?? spawnNamedWorker,
		idleMs: deps.idleMs ?? NAMED_IDLE_MS,
		failure: 'The terrain worker failed.',
		name: 'terrain worker'
	});
	let held = new Map<string, NamedClimbCatalogEntry>();
	let queue: Promise<unknown> = Promise.resolve();

	/** Gives the worker the climbs it does not hold yet. */
	async function sync(catalog: readonly NamedClimbCatalogEntry[]): Promise<Result<void>> {
		const started = worker.ensure();
		if (!started.ok) return started;
		if (started.value) held = new Map();
		const current = new Set(catalog.map((entry) => entry.id));
		const remove = [...held.keys()].filter((id) => !current.has(id));
		if (remove.length) {
			const sent = worker.send({
				kind: 'named-sync',
				add: [],
				remove
			} satisfies NamedClimbCatalogSync);
			if (!sent.ok) return sent;
			for (const id of remove) held.delete(id);
		}
		// A changed entry under a held ID (an athlete-named climb named again) is sent again.
		const missing = catalog.filter((entry) => held.get(entry.id) !== entry);
		for (let from = 0; from < missing.length; from += NAMED_SYNC_CHUNK) {
			const chunk = missing.slice(from, from + NAMED_SYNC_CHUNK);
			const sent = worker.send({
				kind: 'named-sync',
				add: chunk.map((entry) => ({
					id: entry.id,
					checkpoints: entry.checkpoints,
					lengthM: entry.lengthM
				})),
				remove: []
			} satisfies NamedClimbCatalogSync);
			if (!sent.ok) return sent;
			for (const entry of chunk) held.set(entry.id, entry);
		}
		return ok(undefined);
	}

	/** Asks the worker which named climbs were ridden. */
	async function run(
		points: readonly (TerrainPoint | null)[],
		catalog: readonly NamedClimbCatalogEntry[]
	): Promise<Result<readonly NamedClimbAttempt[]>> {
		let synced: Result<void>;
		try {
			synced = await sync(catalog);
		} catch (error) {
			synced = err(`Cannot sync the named-climb catalog: ${String(error)}`);
		}
		if (!synced.ok) {
			worker.close();
			return synced;
		}
		return worker.ask({ kind: 'match-named', points });
	}

	return (points, catalog) => {
		const next = queue.then(() => run(points, catalog));
		queue = next.catch(() => undefined);
		return next;
	};
}
