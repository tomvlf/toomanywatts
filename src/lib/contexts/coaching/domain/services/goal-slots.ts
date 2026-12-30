// SPDX-License-Identifier: Apache-2.0

/**
 * Goal slot expansion (GB 4.1).
 *
 * Expands the athlete's selected recurring weekdays into dated session slots
 * between the start day and the goal day (exclusive — the goal day itself
 * never receives a session). Uses the athlete's local timezone for weekday
 * calculation. Never adds days beyond what the athlete selected.
 *
 * Pure functions: deterministic, no I/O, no clock reads. Invalid input is
 * reported as a Result error, never thrown.
 */

import {
	calendarDayWeekday,
	addDaysToCalendarDay,
	calendarDayDiff,
	isValidCalendarDay,
	validateTimeZone
} from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GoalAvailableDay } from '../goal-model';

/** One dated slot for a prescribed session. */
export type GoalSlot = Readonly<{
	/** Calendar day string (YYYY-MM-DD) in the athlete's local timezone. */
	date: string;
	/** Weekday index (0 = Sunday, 6 = Saturday). */
	weekday: number;
	/** The sport selected for this weekday, if any. */
	sport?: string;
	/** True when the athlete marked this weekday as the one that can be the longest. */
	longest?: boolean;
}>;

/**
 * Expand selected weekdays into dated slots from startDay (inclusive) to
 * goalDay (exclusive). Only the selected weekdays receive slots.
 * Returns err when the days, the calendar days or the timezone are invalid,
 * or when goalDay is not after startDay.
 */
export function expandGoalSlots(
	days: readonly GoalAvailableDay[],
	startDay: string,
	goalDay: string,
	timeZone: string
): Result<readonly GoalSlot[]> {
	const zone = validateTimeZone(timeZone);
	if (!zone.ok) return err(zone.error);
	if (!isValidCalendarDay(startDay) || !isValidCalendarDay(goalDay)) {
		return err('Invalid calendar day in slot expansion.');
	}
	const totalDays = calendarDayDiff(startDay, goalDay);
	if (totalDays <= 0) {
		return err('Goal day must be after the start day.');
	}
	if (days.length === 0) {
		return err('At least one weekday must be selected.');
	}

	// Map weekday index to the athlete's sport selection for that day.
	const sportByWeekday = new Map<number, string | undefined>();
	for (const day of days) {
		if (day.weekday < 0 || day.weekday > 6 || !Number.isInteger(day.weekday)) {
			return err(`Invalid weekday: ${day.weekday}`);
		}
		sportByWeekday.set(day.weekday, day.sport);
	}
	// One day can be the longest; a second mark is a contradiction, not a longer week.
	if (days.filter((day) => day.longest).length > 1)
		return err('Only one training day can be the longest.');
	const longestByWeekday = new Set(days.filter((day) => day.longest).map((day) => day.weekday));

	const slots: GoalSlot[] = [];
	for (let offset = 0; offset < totalDays; offset++) {
		const date = addDaysToCalendarDay(startDay, offset);
		const weekday = calendarDayWeekday(date);
		if (sportByWeekday.has(weekday)) {
			slots.push({
				date,
				weekday,
				sport: sportByWeekday.get(weekday),
				...(longestByWeekday.has(weekday) && { longest: true })
			});
		}
	}
	return ok(slots);
}

/**
 * Group slots into weeks (7-day buckets from the start day).
 * Returns an array of slot arrays, one per week.
 */
export function groupSlotsByWeek(
	slots: readonly GoalSlot[],
	startDay: string
): readonly (readonly GoalSlot[])[] {
	const weeks: GoalSlot[][] = [];
	for (const slot of slots) {
		const weekIndex = Math.floor(calendarDayDiff(startDay, slot.date) / 7);
		while (weeks.length <= weekIndex) weeks.push([]);
		weeks[weekIndex]!.push(slot);
	}
	return weeks;
}
