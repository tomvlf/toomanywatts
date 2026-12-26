// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads everything the Coach page needs.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { DoneActivity } from '../../domain/model';
import type { DoneActivityReader, WorkoutTitleReader } from '../../domain/ports';
import { sportLabel, type CoachOverviewDto } from '../dto';
import type { CoachDay } from './coach-day';
import { buildRoadOverview } from './coach-road';

/** Recorded minutes per day across every sport; null when a day has only unmeasured activities. */
export function recordedByDay(
	activities: readonly DoneActivity[]
): ReadonlyMap<string, number | null> {
	const days = new Map<string, number | null>();
	for (const { day, durationMinutes, simulated } of activities) {
		if (simulated) continue;
		const known = days.get(day) ?? null;
		days.set(day, durationMinutes === null ? known : (known ?? 0) + durationMinutes);
	}
	return days;
}

/**
 * The Coach page's one read beside the plan: the saved activities and the workout titles, once
 * each. Unreadable activities are an error; unreadable titles only leave `--` in their place.
 */
export const ReadCoachRoad =
	(activities: DoneActivityReader, titles: WorkoutTitleReader) =>
	async (overview: CoachOverviewDto): Promise<Result<CoachDay>> => {
		const [done, named] = await Promise.all([activities.list(), titles.list()]);
		if (!done.ok) return err(`Cannot read your saved activities: ${done.error}`);
		return ok({
			overview,
			activities: done.value,
			road: buildRoadOverview({
				plan: overview.plan,
				decision: overview.decision,
				activities: done.value,
				riddenByDate: recordedByDay(done.value),
				titles: named.ok ? named.value : new Map(),
				sportLabel
			})
		});
	};
