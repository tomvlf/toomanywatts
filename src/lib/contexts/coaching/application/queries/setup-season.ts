// SPDX-License-Identifier: Apache-2.0
/**
 * @file The few facts the athlete sees while making a plan.
 */

import type { PlanPreviewWeek } from './preview-week';

/** What one training day becomes in the season's biggest week. */
export type SetupDay = Readonly<{
	/** 0 = Sunday, 6 = Saturday. */
	weekday: number;
	/** `long` is a session that clearly outlasts the week's others; those go by intensity. */
	kind: 'long' | 'hard' | 'easy';
	/** Planned minutes. */
	minutes: number;
}>;

/** The facts the plan setup states about a previewed season, whichever planner made it. */
export type SetupSeason = Readonly<{
	/** The weeks, in order. */
	weeks: readonly PlanPreviewWeek[];
	/** The week with the most scheduled minutes; null when no week schedules anything. */
	peak: Readonly<{ week: number; minutes: number }> | null;
	/** The longest session in minutes; null when there is none. */
	longestMinutes: number | null;
	/** What the goal asks for at its peak; null when the plan has no event to reach. */
	required: Readonly<{ weeklyMinutes: number | null; longestMinutes: number | null }> | null;
	/** The biggest week, day by day. A day without a session is absent, never zero. */
	days: readonly SetupDay[];
	/** Training days over the whole season that no whole workout fits. */
	emptyDays: number;
}>;

/** How far the longest session outlasts the next one before its day is called the long day. */
const LONG = 1.25;

/** Summarise previewed weeks for the plan setup. Nothing here is planned or rounded up. */
export function setupSeason(
	weeks: readonly PlanPreviewWeek[],
	required: SetupSeason['required'] = null
): SetupSeason {
	const biggest = weeks.reduce<PlanPreviewWeek | null>(
		(best, week) =>
			week.scheduledMinutes > 0 && (!best || week.scheduledMinutes > best.scheduledMinutes)
				? week
				: best,
		null
	);
	const lengths = weeks.flatMap((week) => week.planned.map((session) => session.minutes));
	const planned = biggest?.planned ?? [];
	const [top = 0, next = top] = planned.map((session) => session.minutes).sort((a, b) => b - a);
	const hasLong = top >= next * LONG;
	return {
		weeks,
		peak: biggest && { week: biggest.number, minutes: biggest.scheduledMinutes },
		longestMinutes: lengths.length ? Math.max(...lengths) : null,
		required,
		days: planned.map(({ weekday, minutes, intensity }) => ({
			weekday,
			kind: hasLong && minutes === top ? 'long' : intensity,
			minutes
		})),
		emptyDays: weeks.reduce((sum, week) => sum + week.emptyDays, 0)
	};
}
