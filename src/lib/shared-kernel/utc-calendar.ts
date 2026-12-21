// SPDX-License-Identifier: Apache-2.0

/**
 * UTC calendar (GB 1.2). Legacy planning uses UTC day labels.
 * Thin wrapper over calendar-core with the zone fixed to 'UTC'.
 */

import {
	addDaysToCalendarDay,
	calendarDayDiff,
	calendarDayToEpoch,
	calendarDayWeekday,
	epochToCalendarDay,
	isValidCalendarDay,
	type CalendarDay
} from './calendar-core';

export type { CalendarDay };

const UTC = 'UTC';

export function utcToday(epochMs: number): CalendarDay {
	return epochToCalendarDay(epochMs, UTC);
}

export function utcDayToEpoch(day: CalendarDay): number {
	return calendarDayToEpoch(day, UTC);
}

export function utcAddDays(day: CalendarDay, days: number): CalendarDay {
	return addDaysToCalendarDay(day, days, UTC);
}

export function utcDiff(a: CalendarDay, b: CalendarDay): number {
	return calendarDayDiff(a, b, UTC);
}

export function utcWeekday(day: CalendarDay): number {
	return calendarDayWeekday(day, UTC);
}

export { isValidCalendarDay };
