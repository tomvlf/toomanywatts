// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import { plannedBetween, type PlannedWorkout } from '../../domain/planned';
import type { ConnectionStore, PlannedStore } from '../../domain/ports';

export type { PlannedWorkout } from '../../domain/planned';

/** The connected athlete's planned workouts in a stretch of days, with the copy's age. */
export type PlannedView = Readonly<{
	fetchedAt: number;
	/** The days the copy covers; days outside it are unknown, not empty. */
	oldest: string;
	newest: string;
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
			workouts: plannedBetween(calendar, from, to)
		});
	};
