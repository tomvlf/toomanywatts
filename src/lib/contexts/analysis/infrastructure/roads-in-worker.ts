// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the activities on a road in the background.
 */

import type { RoadSearchPort, RoadsMessage, RoadUse } from '../domain/terrain/roads-nearby';
import { keptWorker, type WorkerLike } from './kept-worker';

/** Long enough to look at one ride and tap again; then its memory is free. */
const ROADS_IDLE_MS = 60_000;

/** Starts the background worker. */
const spawnRoadsWorker = (): WorkerLike =>
	new Worker(new URL('./workers/roads-nearby.codec.worker.ts', import.meta.url), {
		type: 'module'
	});

/** The road search in a worker of its own, kept between taps. */
export function roadSearchInWorker(spawn: () => WorkerLike = spawnRoadsWorker): RoadSearchPort {
	const worker = keptWorker<readonly RoadUse[]>({
		spawn,
		idleMs: ROADS_IDLE_MS,
		failure: 'The road search failed.',
		name: 'road search'
	});
	return {
		start: worker.ensure,
		add: (tracks) => worker.send({ kind: 'roads-add', tracks } satisfies RoadsMessage),
		near: (sport, spot) => worker.ask({ kind: 'roads-near', sport, spot } satisfies RoadsMessage),
		close: worker.close
	};
}
