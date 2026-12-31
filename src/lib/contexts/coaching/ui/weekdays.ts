// SPDX-License-Identifier: Apache-2.0
/**
 * @file The days of the week, in the order they stand on screen. Their names come from the
 * kernel's date formats, so they follow the active locale; read them with `weekDays()` inside
 * a component or function, never at module top level.
 */

import { addDaysToCalendarDay } from '$lib/shared-kernel/calendar-core';
import { formatDate } from '$lib/shared-kernel/format';

/** The week from Monday; `weekday` is the planner's index, where Sunday is zero. */
export const WEEK = [
	{ weekday: 1 },
	{ weekday: 2 },
	{ weekday: 3 },
	{ weekday: 4 },
	{ weekday: 5 },
	{ weekday: 6 },
	{ weekday: 0 }
] as const;

/** 2024-01-07 was a Sunday, the planner's index zero; the names are read from real dates. */
const SUNDAY = '2024-01-07';

/** One day of the week with its names on screen, in the active locale. */
export type WeekDay = Readonly<{ label: string; short: string; weekday: number }>;

/** The days of the week with their names, from Monday; call it while mounting or inside a function. */
export function weekDays(): WeekDay[] {
	return WEEK.map(({ weekday }) => {
		const date = addDaysToCalendarDay(SUNDAY, weekday);
		return {
			label: formatDate(date, 'weekday'),
			short: formatDate(date, 'weekdayShort'),
			weekday
		};
	});
}
