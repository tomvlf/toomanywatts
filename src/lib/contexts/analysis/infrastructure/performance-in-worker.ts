// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the numbers of an activity in the background.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { Performance, PerformanceInput } from '../domain/model';
import { keptWorker, type KeptWorker } from './kept-worker';

/** A worker idle this long (ms) is closed; a ride's save or the next job starts a new one. */
export const PERFORMANCE_IDLE_MS = 15_000;

/** The worker that is running; null when there is none. */
let kept: KeptWorker<Performance> | null = null;

/**
 * Run one performance analysis off the UI thread. The cockpit save and the background
 * queue share one worker kept between consecutive analyses, so a backlog of hundreds of
 * recordings does not start and load a worker for each; it closes when idle.
 */
export async function performanceInWorker(input: PerformanceInput): Promise<Result<Performance>> {
	// Copying the samples into the worker is main-thread work proportional to the ride.
	// Start it in a fresh task, so it never adds to the task that just read the samples
	// from IndexedDB: profiled at 6x CPU throttling, a 6-hour ride took 33 ms to read and
	// 22 ms to post, 51 ms when both shared one task.
	await new Promise((resolve) => setTimeout(resolve, 0));
	kept ??= keptWorker<Performance>({
		spawn: () =>
			new Worker(new URL('./workers/performance.worker.ts', import.meta.url), { type: 'module' }),
		idleMs: PERFORMANCE_IDLE_MS,
		failure: 'The performance worker failed.',
		name: 'performance worker'
	});
	const started = kept.ensure();
	if (!started.ok) return started;
	return kept.ask(input);
}
