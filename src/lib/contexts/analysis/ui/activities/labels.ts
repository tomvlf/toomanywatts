// SPDX-License-Identifier: Apache-2.0
import { formatPace } from '$lib/shared-kernel/units';
import {
	addDays,
	weekStart,
	type CalendarDay,
	type Period,
	type Unit
} from '../../application/queries/activity-calendar';

/**
 * Every word on the activities page: period names, times, distances, button names and the
 * summary line. Pure and locale-aware; `locale` and `today` come in as arguments so tests
 * do not depend on the machine. Follows the prototype's sizes and the plan's section 6.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** Format a calendar day with Intl, in UTC so zones never shift the day. */
const say = (day: CalendarDay, options: Intl.DateTimeFormatOptions, locale: string) =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', ...options });

/**
 * Time in minutes as the page shows it: "45m", "5h 05m", and from 100 hours "385h".
 * Null when nothing was measured.
 */
export function formatTime(minutes: number | null, locale?: string): string {
	if (minutes === null) return '--';
	const m = Math.round(minutes);
	if (m >= 6000) return `${Math.round(m / 60).toLocaleString(locale)}h`;
	if (m >= 60) return `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
	return `${m}m`;
}

/**
 * Time with a `+` when some activities did not measure it: "5h 05m+", read out as
 * "at least 5h 05m". Null when no activity measured time at all.
 */
export function formatTimePartial(
	minutes: number | null,
	missing: number,
	locale?: string
): { text: string; label: string } {
	const text = formatTime(minutes, locale);
	if (minutes === null || missing === 0) return { text, label: text };
	return { text: `${text}+`, label: `at least ${text}` };
}

/** Distance in kilometres: "70.6 km", "375 km", or `--`. */
export function formatDistance(km: number | null, locale?: string): string {
	if (km === null) return '--';
	if (km >= 100) return `${Math.round(km).toLocaleString(locale)} km`;
	return `${km.toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
}

/** Climbing in metres: "575 m up", or `--`. */
export function formatClimbing(metres: number | null, locale?: string): string {
	if (metres === null) return '--';
	return `${Math.round(metres).toLocaleString(locale)} m up`;
}

/** Activity count: "4 activities", "1 activity". */
export function formatCount(count: number, locale?: string): string {
	return `${count.toLocaleString(locale)} ${count === 1 ? 'activity' : 'activities'}`;
}

/** A week as its dates in the reader's own order: "7–13 Dec", "28 Dec – 3 Jan". */
function weekDates(from: CalendarDay, to: CalendarDay, locale: string, year = false): string {
	const format = new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC',
		...(year && { year: 'numeric' })
	});
	return format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));
}

/**
 * The name of a period on its total: "This week", "Last week" or the dates, the month, the
 * year. Weeks and months carry no year: the year stands beside them.
 */
export function periodName(period: Period, today: CalendarDay, locale: string): string {
	const { unit, from, to } = period;
	if (unit === 'year') return from.slice(0, 4);
	if (unit === 'month') return say(from, { month: 'long' }, locale);
	const thisWeek = weekStart(today);
	if (from === thisWeek) return 'This week';
	if (from === addDays(thisWeek, -7)) return 'Last week';
	return weekDates(from, to, locale);
}

/** The same where the year does not stand beside it: "November 2025", "3–9 Nov 2025". */
export function periodTitle(period: Period, today: CalendarDay, locale: string): string {
	const { unit, from, to } = period;
	if (unit === 'year' || from.slice(0, 4) === today.slice(0, 4))
		return periodName(period, today, locale);
	return unit === 'month' ? monthTitle(from, today, locale) : weekDates(from, to, locale, true);
}

/** "December", with the year when it is not this year. */
export const monthTitle = (month: CalendarDay, today: CalendarDay, locale: string) =>
	say(
		month,
		month.slice(0, 4) === today.slice(0, 4)
			? { month: 'long' }
			: { month: 'long', year: 'numeric' },
		locale
	);

/** "Thursday 24 December 2026", for a dialog title and a row's spoken date. */
export const dayTitle = (day: CalendarDay, locale: string) =>
	say(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, locale);

/** "Thu 24 Dec 2026", for a row outside the month list. */
export const dayShort = (day: CalendarDay, locale: string) =>
	say(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, locale);

/** The short weekday, "Thu". */
export const weekdayShort = (day: CalendarDay, locale: string) =>
	say(day, { weekday: 'short' }, locale);

/** The text under a column: a weekday, a day number, or a month (one letter when narrow). */
export function columnLabel(unit: Unit, day: CalendarDay, wide: boolean, locale: string): string {
	if (unit === 'week') return weekdayShort(day, locale);
	if (unit === 'month') return String(Number(day.slice(8)));
	return say(day, { month: wide ? 'short' : 'narrow' }, locale);
}

/**
 * The accessible name of a block button. A day in a week: "Thursday 24 December, 2h 27m".
 * A week button in a month: "14 to 20 December, 6h 57m". A month in a year: "June, 38h 10m".
 * An empty column is disabled and needs no name.
 */
export function blockButtonName(
	unit: Unit,
	from: CalendarDay,
	to: CalendarDay,
	minutes: number | null,
	locale: string
): string {
	const time = formatTime(minutes, locale);
	if (unit === 'year') {
		return `${say(from, { month: 'long' }, locale)}, ${time}`;
	}
	if (unit === 'month') {
		// A week button inside a month view
		const sameMonth = from.slice(0, 7) === to.slice(0, 7);
		const monthName = say(to, { month: 'long' }, locale);
		if (sameMonth) {
			return `${Number(from.slice(8, 10))} to ${Number(to.slice(8, 10))} ${monthName}, ${time}`;
		}
		return `${say(from, { day: 'numeric', month: 'short' }, locale)} to ${say(to, { day: 'numeric', month: 'short' }, locale)}, ${time}`;
	}
	// A day in a week view
	return `${say(from, { weekday: 'long', day: 'numeric', month: 'long' }, locale)}, ${time}`;
}

/** Climbing in a column of its own: "550 m", or `--`. */
export const formatUp = (metres: number | null, locale?: string) =>
	metres === null ? '--' : `${Math.round(metres).toLocaleString(locale)} m`;

/** A run's speed is its pace ("5:39 /km"), any other sport's is km/h; `--` when unknown. */
export function formatSpeed(sport: string, kmh: number | null, locale?: string): string {
	if (kmh === null || !(kmh > 0)) return '--';
	if (sport === 'run') return formatPace(3600 / kmh).replace(' min/km', ' /km');
	return `${kmh.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km/h`;
}

/** The one number that says most about an activity: its distance, else its time. */
export const mainValue = (km: number | null, minutes: number | null, locale?: string) =>
	km === null ? formatTime(minutes, locale) : formatDistance(km, locale);

/** One total of the summary line: what shows, and what is read out. */
export type SummaryPart = Readonly<{ text: string; label: string }>;

/**
 * The line under the totals: "70.6 km", "575 m up", "4 activities". A value nothing measured
 * is left out; one that part of the activities lack gets a `+`, read out as "at least".
 */
export function summaryParts(
	totals: Readonly<{ activities: number; distanceM: Total; elevationGainM: Total }>,
	locale?: string
): SummaryPart[] {
	if (!totals.activities) return [{ text: 'No activities', label: 'No activities' }];
	const part = (total: Total, text: string): SummaryPart[] =>
		total.sum === null
			? []
			: [total.missing ? { text: `${text}+`, label: `at least ${text}` } : { text, label: text }];
	const count = formatCount(totals.activities, locale);
	return [
		...part(totals.distanceM, formatDistance((totals.distanceM.sum ?? 0) / 1000, locale)),
		...part(totals.elevationGainM, formatClimbing(totals.elevationGainM.sum, locale)),
		{ text: count, label: count }
	];
}
type Total = Readonly<{ sum: number | null; missing: number }>;
