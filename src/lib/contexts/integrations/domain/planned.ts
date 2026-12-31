// SPDX-License-Identifier: Apache-2.0
/**
 * @file Workouts that are planned on Intervals.icu.
 */

import { addDays, type Day } from './history';

/**
 * A workout planned on the athlete's Intervals.icu calendar. Shown beside the coach's plan,
 * never merged into it. Events carrying TMW's `toomanywatts:plan:` external ID prefix are the
 * coach's own synced sessions (created, updated and deleted by SyncPlanToIntervals); every other
 * event is read-only here.
 */
export type PlannedWorkout = Readonly<{
	/** The unique name of the planned workout there. */
	id: string;
	/** The day it is planned for. */
	day: Day;
	/** Its title. */
	name: string;
	/** Intervals.icu activity type, such as Ride or Run; null when unset. */
	type: string | null;
	/** How long it should take, in seconds; null when unknown. */
	movingSeconds: number | null;
	/** The training load Intervals.icu expects; null when unknown. */
	load: number | null;
	/** The event's external ID, when one was set; TMW's own events carry the plan prefix. */
	externalId: string | null;
	/** The event description, when set; a TMW plan manifest carries the plan JSON in it. */
	description: string | null;
}>;

/** The fetched calendar stretch and when it was fetched; kept until the next refresh. */
export type PlannedCalendar = Readonly<{
	/** The account it belongs to. */
	athleteId: string;
	/** When it was fetched, in Unix milliseconds. */
	fetchedAt: number;
	/** The first day of the copy. */
	oldest: Day;
	/** The last day of the copy. */
	newest: Day;
	/** The planned workouts. */
	workouts: readonly PlannedWorkout[];
}>;

/** A refresh reads last week (late changes) and the next eight weeks. */
export const PLANNED_DAYS_BACK = 7;
/** How many days ahead a refresh reads. */
export const PLANNED_DAYS_AHEAD = 56;
/**
 * A background refresh reuses the saved copy while it is younger than this, instead of
 * spending a request every run (owner decision 2026-12-31, sync efficiency). The athlete's
 * own Refresh on the Calendar always fetches.
 */
export const PLANNED_FRESH_MS = 6 * 3_600_000;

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
