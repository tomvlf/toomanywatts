// SPDX-License-Identifier: Apache-2.0
import { addDays, type Day } from './history';

/**
 * A workout planned on the athlete's Intervals.icu calendar. Read-only here: it is shown
 * beside the coach's plan, never merged into it, and nothing here changes it.
 */
export type PlannedWorkout = Readonly<{
	id: string;
	day: Day;
	name: string;
	/** Intervals.icu activity type, such as Ride or Run; null when unset. */
	type: string | null;
	movingSeconds: number | null;
	load: number | null;
}>;

/** The fetched calendar stretch and when it was fetched; kept until the next refresh. */
export type PlannedCalendar = Readonly<{
	athleteId: string;
	fetchedAt: number;
	oldest: Day;
	newest: Day;
	workouts: readonly PlannedWorkout[];
}>;

/** A refresh reads last week (late changes) and the next eight weeks. */
export const PLANNED_DAYS_BACK = 7;
export const PLANNED_DAYS_AHEAD = 56;

/** The days a planned-workout refresh reads around `today`. */
export const plannedRange = (today: Day): Readonly<{ oldest: Day; newest: Day }> => ({
	oldest: addDays(today, -PLANNED_DAYS_BACK),
	newest: addDays(today, PLANNED_DAYS_AHEAD)
});

/** The workouts of a stretch of days, by day then name, for one calendar week or month. */
export function plannedBetween(
	calendar: PlannedCalendar,
	from: Day,
	to: Day
): readonly PlannedWorkout[] {
	return calendar.workouts
		.filter((workout) => workout.day >= from && workout.day <= to)
		.sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
}
