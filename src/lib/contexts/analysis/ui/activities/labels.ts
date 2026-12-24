// SPDX-License-Identifier: Apache-2.0
import type { CalendarDay, Period, Unit } from '../../application/queries/activity-calendar';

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
	const fixed = km.toFixed(1);
	return `${fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed} km`;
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

/**
 * The name of a period for its total button. "This week" and "Last week" for the current
 * and previous week; otherwise the dates. A month is its name, with the year when it is
 * not this year. A year is its number. Week names never carry a year: the year stands
 * beside them.
 */
export function periodName(
	period: Period,
	today: CalendarDay,
	locale: string
): string {
	const { unit, from, to } = period;
	if (unit === 'year') return from.slice(0, 4);
	if (unit === 'month') {
		const old = from.slice(0, 4) !== today.slice(0, 4);
		const year: Intl.DateTimeFormatOptions = old ? { year: 'numeric' } : {};
		return say(from, { month: 'long', ...year }, locale);
	}
	// Week
	const thisWeek = periodAtWeek(today);
	if (from === thisWeek.from) return 'This week';
	const lastWeek = periodAtWeek(addDays(thisWeek.from, -7));
	if (from === lastWeek.from) return 'Last week';
	const old = from.slice(0, 4) !== today.slice(0, 4);
	const year: Intl.DateTimeFormatOptions = old ? { year: 'numeric' } : {};
	if (from.slice(0, 7) === to.slice(0, 7)) {
		// Same month: "14–20 Dec"
		return `${Number(from.slice(8, 10))}–${say(to, { day: 'numeric', month: 'short', ...year }, locale)}`;
	}
	// Spans two months: "28 Dec – 3 Jan"
	return `${say(from, { day: 'numeric', month: 'short' }, locale)} – ${say(to, { day: 'numeric', month: 'short', ...year }, locale)}`;
}

/** The Monday-to-Sunday week around a day. */
function periodAtWeek(day: CalendarDay): { from: CalendarDay; to: CalendarDay } {
	const date = new Date(`${day}T00:00:00Z`);
	const weekday = (date.getUTCDay() + 6) % 7; // Monday = 0
	const from = new Date(date.getTime() - weekday * 86_400_000);
	const to = new Date(from.getTime() + 6 * 86_400_000);
	return {
		from: from.toISOString().slice(0, 10),
		to: to.toISOString().slice(0, 10)
	};
}

/** Shift a day by whole days, forwards or backwards. */
function addDays(day: CalendarDay, days: number): CalendarDay {
	return new Date(new Date(`${day}T00:00:00Z`).getTime() + days * 86_400_000)
		.toISOString()
		.slice(0, 10);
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

/**
 * The summary line under the totals: "70.6 km · 575 m up · 4 activities". Parts that
 * nothing measured are left out; when every part is missing the line is empty.
 */
export function summaryLine(
	parts: {
		distanceKm: number | null;
		climbingM: number | null;
		count: number;
	},
	locale?: string
): string {
	const segments: string[] = [];
	if (parts.distanceKm !== null) segments.push(formatDistance(parts.distanceKm, locale));
	if (parts.climbingM !== null) segments.push(formatClimbing(parts.climbingM, locale));
	if (parts.count > 0) segments.push(formatCount(parts.count, locale));
	return segments.join(' · ');
}
