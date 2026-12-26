// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out which days stand where in a month, and where the keyboard moves.
 */

import { addDaysToCalendarDay } from '$lib/shared-kernel/calendar-core';

/** Dates here are `YYYY-MM-DD` labels; a month is their `YYYY-MM`. No clock, no zone. */
export const monthOf = (day: string): string => day.slice(0, 7);

/** The day a number of days later. */
const add = (day: string, days: number) => addDaysToCalendarDay(day, days);
/** Monday = 0, so weeks start on Monday as everywhere in the app. */
const column = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/** The same day `months` later, or that month's last day when it is shorter. */
export function addMonths(day: string, months: number): string {
	const [year, month, date] = day.split('-').map(Number) as [number, number, number];
	const last = new Date(Date.UTC(year, month + months, 0, 12)).getUTCDate();
	return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last), 12))
		.toISOString()
		.slice(0, 10);
}

/** A month as whole weeks, Monday first; days of other months are null. */
export function monthGrid(month: string): (string | null)[][] {
	const first = `${month}-01`;
	const lead = column(first);
	const weeks: (string | null)[][] = [];
	for (let day = add(first, -lead); monthOf(day) <= month; day = add(day, 7))
		weeks.push(
			Array.from({ length: 7 }, (_, i) => add(day, i)).map((cell) =>
				monthOf(cell) === month ? cell : null
			)
		);
	return weeks;
}

/** Where a key moves the focus from `day`; null for a key the grid does not use. */
export function moveDay(day: string, key: string): string | null {
	switch (key) {
		case 'ArrowLeft':
			return add(day, -1);
		case 'ArrowRight':
			return add(day, 1);
		case 'ArrowUp':
			return add(day, -7);
		case 'ArrowDown':
			return add(day, 7);
		case 'Home':
			return add(day, -column(day));
		case 'End':
			return add(day, 6 - column(day));
		case 'PageUp':
			return addMonths(day, -1);
		case 'PageDown':
			return addMonths(day, 1);
		default:
			return null;
	}
}
