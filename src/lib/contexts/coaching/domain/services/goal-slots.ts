// SPDX-License-Identifier: Apache-2.0

/**
 * Goal slot expansion (GB 4.1).
 *
 * Expands the athlete's selected recurring weekdays into dated session slots
 * between the start day and the goal day (exclusive — the goal day itself
 * never receives a session). Uses the athlete's local timezone for weekday
 * calculation. Never adds days beyond what the athlete selected.
 *
 * Pure functions: deterministic, no I/O, no clock reads.
 */

import { calendarDayWeekday, addDaysToCalendarDay, calendarDayDiff, isValidCalendarDay } from '$lib/shared-kernel/calendar-core';
import type { GoalAvailableDay } from '../goal-model';

/** One dated slot for a prescribed session. */
export type GoalSlot = Readonly<{
	/** Calendar day string (YYYY-MM-DD) in the athlete's local timezone. */
	date: string;
	/** Weekday index (0 = Sunday, 6 = Saturday). */
	weekday: number;
	/** The sport selected for this weekday, if any. */
	sport?: string;
}>;

/**
 * Expand selected weekdays into dated slots from startDay (inclusive) to
 * goalDay (exclusive). Only the selected weekdays receive slots.
 *
 * @throws Error when days are invalid or goalDay is not after startDay.
 */
export function expandGoalSlots(
	days: readonly GoalAvailableDay[],
	startDay: string,
	goalDay: string,
	timeZone: string
): readonly GoalSlot[] {
	if (!isValidCalendarDay(startDay) || !isValidCalendarDay(goalDay)) {
		throw new Error('Invalid calendar day in slot expansion.');
	}
	const totalDays = calendarDayDiff(startDay, goalDay, timeZone);
	if (totalDays <= 0) {
		throw new Error('Goal day must be after the start day.');
	}
	if (days.length === 0) {
		throw new Error('At least one weekday must be selected.');
	}

	// Map weekday index to the athlete's sport selection for that day.
	const sportByWeekday = new Map<number, string | undefined>();
	for (const day of days) {
		if (day.weekday < 0 || day.weekday > 6 || !Number.isInteger(day.weekday)) {
			throw new Error(`Invalid weekday: ${day.weekday}`);
		}
		sportByWeekday.set(day.weekday, day.sport);
	}

	const slots: GoalSlot[] = [];
	for (let offset = 0; offset < totalDays; offset++) {
		const date = addDaysToCalendarDay(startDay, offset, timeZone);
		const weekday = calendarDayWeekday(date, timeZone);
		if (sportByWeekday.has(weekday)) {
			slots.push({ date, weekday, sport: sportByWeekday.get(weekday) });
		}
	}
	return slots;
}

/**
 * Group slots into weeks (7-day buckets from the start day).
 * Returns an array of slot arrays, one per week.
 */
export function groupSlotsByWeek(
	slots: readonly GoalSlot[],
	startDay: string,
	timeZone: string
): readonly (readonly GoalSlot[])[] {
	const weeks: GoalSlot[][] = [];
	for (const slot of slots) {
		const weekIndex = Math.floor(calendarDayDiff(startDay, slot.date, timeZone) / 7);
		while (weeks.length <= weekIndex) weeks.push([]);
		weeks[weekIndex]!.push(slot);
	}
	return weeks;
}
