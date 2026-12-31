// SPDX-License-Identifier: Apache-2.0
import { formatDate } from '$lib/shared-kernel/format';
import { mondayOf, shiftDay } from '$lib/contexts/coaching/application/queries/plan-calendar';
import { messages } from '../messages';
/** Words for the calendar page: a month's name, a day's name, a long date. */

/** The shown month's name, with the year when it is not the current one. */
export function monthName(month: string, today: string): string {
	return formatDate(`${month}-01`, month.slice(0, 4) === today.slice(0, 4) ? 'month' : 'monthYear');
}

/** The chosen day's name on the card: "Today", "Tomorrow", "Yesterday", else "Sat 26 Dec". */
export function dayName(day: string, today: string): string {
	const m = messages();
	const apart = Math.round(
		(Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
	);
	if (apart === 0) return m.today;
	if (apart === 1) return m.tomorrow;
	if (apart === -1) return m.yesterday;
	return formatDate(day, Math.abs(apart) > 200 ? 'weekdayDate' : 'weekdayDay');
}

/** A short day name, for "Moved from Thu 24 Dec". */
export function shortDay(day: string): string {
	return formatDate(day, 'weekdayDay');
}

/** The card's full date for its aria-label, e.g. "Saturday 26 December 2026". */
export function longDate(day: string): string {
	return formatDate(day, 'weekdayDateLong');
}

/** A day's weekday in full, for "Moved to Friday" and the Add sheet's title. */
export function weekdayLong(day: string): string {
	return formatDate(day, 'weekday');
}

/** The name of the week line: "This week", "Next week", "Last week", else "Week of 1 Mar". */
export function weekLineName(start: string, today: string): string {
	const m = messages();
	const monday = mondayOf(today);
	if (start === monday) return m.this_week;
	if (start === shiftDay(monday, 7)) return m.next_week;
	if (start === shiftDay(monday, -7)) return m.last_week;
	return m.week_of(formatDate(start, 'day'));
}
