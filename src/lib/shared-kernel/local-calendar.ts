// SPDX-License-Identifier: Apache-2.0

/**
 * Local calendar (GB 1.2). Goal-based planning uses the athlete's local
 * timezone; the IANA zone is stored in the plan. Thin wrapper over
 * calendar-core with an explicit zone parameter. Invalid zones throw —
 * never a silent UTC fallback.
 */

import {
	addDaysToCalendarDay,
	calendarDayDiff,
	calendarDayToEpoch,
	calendarDayWeekday,
	epochToCalendarDay,
	isValidCalendarDay,
	validateTimeZone,
	type CalendarDay
} from './calendar-core';

export type { CalendarDay };

/** Assert the zone is valid; throws with an explicit error otherwise. */
function requireZone(timeZone: string): string {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	return validation.timeZone;
}

export function localToday(epochMs: number, timeZone: string): CalendarDay {
	return epochToCalendarDay(epochMs, requireZone(timeZone));
}

export function localDayToEpoch(day: CalendarDay, timeZone: string): number {
	return calendarDayToEpoch(day, requireZone(timeZone));
}

export function localAddDays(day: CalendarDay, days: number, timeZone: string): CalendarDay {
	return addDaysToCalendarDay(day, days, requireZone(timeZone));
}

export function localDiff(a: CalendarDay, b: CalendarDay, timeZone: string): number {
	return calendarDayDiff(a, b, requireZone(timeZone));
}

export function localWeekday(day: CalendarDay, timeZone: string): number {
	return calendarDayWeekday(day, requireZone(timeZone));
}

export { isValidCalendarDay, validateTimeZone };
