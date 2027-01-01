// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "in which week of the plan does this activity belong?".
 */

import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import { weekTime, type PlanCalendarDto } from './plan-calendar';

/** Where one activity belongs: its day, its week with the time done, and its planned session. */
export type ActivityWeek = Readonly<{
	/** The activity's own day, "YYYY-MM-DD", to open the calendar on. */
	day: string;
	/** The Monday its week starts on. */
	weekStart: string;
	/** Today, to tell this week from an older one. */
	today: string;
	/** "1 h 51 of 4 h 32", or the time done alone when nothing was planned. */
	time: string;
	/** The planned session this activity completed; null when it completed none. */
	planned: Readonly<{ workoutId: ID; minutes: number }> | null;
}>;

/** Read the week an activity belongs to from the one plan calendar every page shares. */
export const ReadActivityWeek =
	(
		planCalendar: (from: string, to: string) => Promise<Result<PlanCalendarDto>>,
		dayOf: (time: number) => string
	) =>
	async (
		activityId: ID,
		recordedAt: number,
		plannedSessionId?: ID | null
	): Promise<Result<ActivityWeek>> => {
		const day = dayOf(recordedAt);
		const read = await planCalendar(day, day);
		if (!read.ok) return read;
		const [week] = read.value.weeks;
		// The activity's own day first; a session moved to another day still counts in its week.
		const session = week.days
			.flatMap(({ sessions }) => sessions)
			.find(
				({ id, recordingId }) =>
					recordingId === activityId || (plannedSessionId != null && id === plannedSessionId)
			);
		return ok({
			day,
			weekStart: week.start,
			today: read.value.today,
			time: weekTime(week),
			planned: session ? { workoutId: session.workoutId, minutes: session.minutes } : null
		});
	};
