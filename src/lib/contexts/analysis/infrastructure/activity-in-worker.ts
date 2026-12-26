// SPDX-License-Identifier: Apache-2.0
/**
 * @file Does the calculations for the page of one activity in the background.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { ActivityStreamsInput, ActivityStreamsPort } from '../domain/ports';
import type { LapStats } from '../domain/activity-streams/laps';
import type { RangeSummary, Split, Timeline } from '../domain/activity-streams/timeline';
import type { MeasuredSummary } from '../domain/activity-streams/measured';
import type { Distribution } from '../domain/activity-streams/distribution';
import type { BestSpan } from '../domain/activity-streams/efforts';
import type { Land } from '../domain/activity-streams/land';
import type { ActivityMessage } from '../domain/activity-streams/protocol';
import { keptWorker, type WorkerLike } from './kept-worker';

/** A page left open this long (ms) closes the worker; the next request starts and loads one. */
export const ACTIVITY_IDLE_MS = 15_000;

/**
 * The activity page's computations in one kept worker. The samples cross once per activity:
 * a request for another activity, or the first after the worker restarted, loads them first.
 */
export function activityStreamsInWorker(
	spawn: () => WorkerLike = () =>
		new Worker(new URL('./workers/activity.worker.ts', import.meta.url), { type: 'module' })
): ActivityStreamsPort {
	const kept = keptWorker<unknown>({
		spawn,
		idleMs: ACTIVITY_IDLE_MS,
		failure: 'The activity worker failed.',
		name: 'activity worker'
	});
	let loaded: ActivityStreamsInput | null = null;

	/**
	 * Asks the background worker one question; sends the samples only when it does not hold them yet.
	 */
	async function ask<T>(input: ActivityStreamsInput, message: ActivityMessage): Promise<Result<T>> {
		const started = kept.ensure();
		if (!started.ok) return started;
		if (started.value || loaded !== input) {
			// Copying the samples is main-thread work proportional to the ride: give it a task
			// of its own, apart from the one that read them from storage.
			await new Promise((resolve) => setTimeout(resolve, 0));
			const sent = kept.send({ type: 'load', input } satisfies ActivityMessage);
			if (!sent.ok) return sent;
			loaded = input;
		}
		return kept.ask(message) as Promise<Result<T>>;
	}

	return {
		laps: (input, lapSteps) =>
			ask<(LapStats | null)[]>(input, { type: 'laps', id: input.id, lapSteps }),
		timeline: (input, budget) => ask<Timeline>(input, { type: 'timeline', id: input.id, budget }),
		splits: (input, length) => ask<Split[]>(input, { type: 'splits', id: input.id, length }),
		measured: (input, ftp) => ask<MeasuredSummary>(input, { type: 'measured', id: input.id, ftp }),
		ranges: (input, spans) => ask<RangeSummary[]>(input, { type: 'ranges', id: input.id, spans }),
		bests: (input, durations) => ask<BestSpan[]>(input, { type: 'bests', id: input.id, durations }),
		heartZones: (input, zones) =>
			ask<number[] | null>(input, { type: 'heartZones', id: input.id, zones }),
		land: (input, points) => ask<Land | null>(input, { type: 'land', id: input.id, points }),
		distribution: (input, budget) =>
			ask<Distribution | null>(input, { type: 'distribution', id: input.id, budget })
	};
}
