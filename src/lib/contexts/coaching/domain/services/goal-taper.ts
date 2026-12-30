// SPDX-License-Identifier: Apache-2.0

/**
 * Goal plan taper (rule 'goal-taper', owner-approved 2026-12-23).
 *
 * The taper is the window the phase policy labels 'taper': the last seven days
 * before the goal, or a quarter of a shorter plan. Every taper day counts for
 * TAPER_TARGET_DEFAULT of a normal day. At most one session is hard, none in the
 * last TAPER_HARD_FREE_DAYS, and the last session before the goal is a short, easy
 * one. Sources and labels are in docs/coach-evidence.md.
 *
 * Roles depend only on the plan's start, goal and selected weekdays, so a later
 * recalculation of the plan finds the same hard day and the same last session.
 *
 * Pure functions: deterministic, no I/O, no clock reads.
 */

import { addDaysToCalendarDay } from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { CapacityVector, GoalAvailableDay, GoalSessionRole } from '../goal-model';
import { daysBetween } from './dates';
import { expandGoalSlots, groupSlotsByWeek } from './goal-slots';
import type { TrajectoryWeekTarget } from './goal-trajectory';
import {
	TAPER_HARD_FREE_DAYS,
	TAPER_TARGET_DEFAULT,
	taperDays,
	type PhaseSeason
} from './phase-policy';

/** The taper of one goal plan. */
export type GoalTaper = Readonly<{
	/** First day of the taper. */
	startDay: string;
	/** The day of the goal. */
	goalDay: string;
	/** Role of every selected day in the taper, by date. */
	roles: ReadonlyMap<string, GoalSessionRole>;
}>;

/**
 * The season of a goal plan. Goal plans are saved with linear periodization and
 * priority B; the phase labels and the taper both read this one season.
 */
export const goalSeason = (startDate: string, goalDate: string): PhaseSeason => ({
	startDate,
	goal: { date: goalDate, priority: 'B' },
	periodization: 'linear'
});

/** Assign the taper's roles from the calendar alone. */
export function planGoalTaper(
	days: readonly GoalAvailableDay[],
	season: PhaseSeason,
	timeZone: string
): Result<GoalTaper> {
	const goalDay = season.goal.date;
	const expanded = expandGoalSlots(days, season.startDate, goalDay, timeZone);
	if (!expanded.ok) return err(expanded.error);
	const slots = expanded.value;
	const startDay = addDaysToCalendarDay(goalDay, -taperDays(season));
	/** True when a day is far enough before the goal for a hard session. */
	const early = (date: string) => daysBetween(date, goalDay) > TAPER_HARD_FREE_DAYS;

	const dates = slots.map((slot) => slot.date).filter((date) => date >= startDay);
	const lastDay = dates.at(-1);
	const candidate = dates.filter((date) => date !== lastDay && early(date)).at(-1);
	// The session on the day before the taper may be hard; do not follow it with another.
	const afterNormalDay = slots.some(
		(slot) => slot.date < startDay && candidate && daysBetween(slot.date, candidate) === 1
	);
	const hardDay = afterNormalDay ? undefined : candidate;

	const roles = new Map<string, GoalSessionRole>();
	for (const week of groupSlotsByWeek(slots, season.startDate))
		week.forEach((slot, index) => {
			const { date } = slot;
			if (date < startDay) return;
			// The taper's long session goes to the day the athlete marked as the one that can
			// be the longest when it is in the taper; without a mark the week's first slot has it.
			const marked = week.some((item) => item.longest);
			roles.set(
				date,
				date === lastDay
					? 'recovery'
					: date === hardDay
						? 'intensity'
						: (marked ? slot.longest : index === 0) && early(date)
							? 'long'
							: week.length >= 3 && index === week.length - 1
								? 'recovery'
								: 'endurance'
			);
		});
	return ok({ startDay, goalDay, roles });
}

/** Whether a seven-day plan week contains a taper day. */
export const touchesTaper = (taper: GoalTaper, weekStart: string): boolean =>
	daysBetween(weekStart, taper.startDay) <= 6;

/** The last normal week before the taper, or the first week when the taper has already begun. */
export const normalWeekTarget = (
	targets: readonly TrajectoryWeekTarget[],
	taper: GoalTaper
): CapacityVector =>
	(targets.findLast((week) => !touchesTaper(taper, week.weekStart)) ?? targets[0]!).target;

/**
 * Replace the target of every week that touches the taper with its share of the
 * last normal week: a full day's share per normal day, TAPER_TARGET_DEFAULT per
 * taper day, and nothing for days beyond the goal.
 */
export function taperTargets(
	targets: readonly TrajectoryWeekTarget[],
	taper: GoalTaper
): readonly TrajectoryWeekTarget[] {
	const normal = normalWeekTarget(targets, taper);
	return targets.map((week) => {
		if (!touchesTaper(taper, week.weekStart)) return week;
		const length = Math.min(7, daysBetween(week.weekStart, taper.goalDay));
		const normalDays = Math.max(0, daysBetween(week.weekStart, taper.startDay));
		const share = (normalDays + (length - normalDays) * TAPER_TARGET_DEFAULT) / 7;
		/** Makes a number smaller by a factor; an unknown number stays unknown. */
		const scale = (value: number | null, factor: number) =>
			value === null ? null : Math.round(value * factor);
		return {
			...week,
			target: {
				...normal,
				weeklyMinutes: scale(normal.weeklyMinutes, share),
				longestSessionMinutes: scale(
					normal.longestSessionMinutes,
					normalDays > 0 ? 1 : TAPER_TARGET_DEFAULT
				),
				intensityMinutes: scale(normal.intensityMinutes, share)
			},
			appliedRules: [
				{
					id: 'goal-taper',
					explanation: `Taper from ${taper.startDay}: each day until the goal counts for ${Math.round(TAPER_TARGET_DEFAULT * 100)}% of a day in the last normal week (${normal.weeklyMinutes ?? '?'} min), and a week cut short by the goal only gets its own days.`
				}
			]
		};
	});
}
