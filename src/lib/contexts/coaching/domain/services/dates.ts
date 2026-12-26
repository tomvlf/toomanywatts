// SPDX-License-Identifier: Apache-2.0
/**
 * @file Counts with days.
 */

/** Parse a YYYY-MM-DD plan date to epoch milliseconds, rejecting dates the parser rolls forward. */
export function dateTimestamp(value: string): number | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const timestamp = Date.parse(`${value}T00:00:00Z`);
	return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
		? timestamp
		: null;
}

export {
	calendarDayDiff as daysBetween,
	addDaysToCalendarDay as addDays,
	calendarDayWeekday as weekday
} from '$lib/shared-kernel/calendar-core';
