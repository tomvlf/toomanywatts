// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "what is planned on Intervals.icu?" from the copy on this device.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { PLAN_EXTERNAL_PREFIX } from '../../domain/plan-sync';
import { plannedBetween, type PlannedWorkout } from '../../domain/planned';
import type { ConnectionStore, PlannedStore } from '../../domain/ports';

export type { PlannedWorkout } from '../../domain/planned';

/** The connected athlete's planned workouts in a stretch of days, with the copy's age. */
export type PlannedView = Readonly<{
	/** When the copy was made, in Unix milliseconds. */
	fetchedAt: number;
	/** The days the copy covers; days outside it are unknown, not empty. */
	oldest: string;
	/** The last day of the copy. */
	newest: string;
	/** The planned workouts. */
	workouts: readonly PlannedWorkout[];
}>;

/** Null when not connected or nothing was fetched for this athlete yet. */
export const readPlannedWorkouts =
	(store: ConnectionStore, planned: PlannedStore) =>
	(from: string, to: string): Result<PlannedView | null> => {
		const linked = store.read();
		if (!linked.ok) return linked;
		const read = planned.read();
		if (!read.ok) return read;
		const calendar = read.value;
		if (!linked.value || !calendar || calendar.athleteId !== linked.value.athleteId)
			return ok(null);
		return ok({
			fetchedAt: calendar.fetchedAt,
			oldest: calendar.oldest,
			newest: calendar.newest,
			// The coach's own synced events are already drawn by the coaching calendar; only
			// other people's planned workouts show here as read-only gray outlines.
			workouts: plannedBetween(calendar, from, to).filter(
				(workout) =>
					workout.externalId === null || !workout.externalId.startsWith(PLAN_EXTERNAL_PREFIX)
			)
		});
	};
