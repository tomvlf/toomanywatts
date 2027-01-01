// SPDX-License-Identifier: Apache-2.0
import { formatDate, formatNumber, hours, shortHours } from '$lib/shared-kernel/format';
import { formatPace } from '$lib/shared-kernel/units';
import { unitWords } from '$lib/shared-kernel/locale';
import { getSport, paceShownOver } from '$lib/shared-kernel/sports';
import { messages } from '../messages';
import {
	addDays,
	weekStart,
	type CalendarDay,
	type Period,
	type Unit
} from '../../application/queries/activity-calendar';

/**
 * Every word on the activities page: period names, times, distances, button names and the
 * summary line, in the app's one way of writing dates and numbers. `today` comes in as an
 * argument so tests do not depend on the clock.
 */

/** Time in minutes: "45 min", "5 h 05", and from 100 hours "385 h"; `--` when nothing was measured. */
export const formatTime = (minutes: number | null): string =>
	minutes !== null && minutes >= 6000 ? `${formatNumber(minutes / 60)} h` : hours(minutes);

/** Time with a `+` when some activities did not measure it: "5 h 05+", read out as "at least 5 h 05". */
export function formatTimePartial(
	minutes: number | null,
	missing: number
): { text: string; label: string } {
	const text = formatTime(minutes);
	if (minutes === null || missing === 0) return { text, label: text };
	return { text: `${text}+`, label: messages().at_least(text) };
}

/** Distance in kilometres: "70.6 km", "375 km", or `--`. */
export const formatDistance = (km: number | null): string =>
	km === null ? '--' : `${formatNumber(km, km >= 100 ? 0 : 1)} km`;

/** Climbing in metres: "575 m up", or `--`. */
export function formatClimbing(metres: number | null): string {
	if (metres === null) return '--';
	return messages().climbing_up(formatNumber(metres));
}

/** Activity count: "4 activities", "1 activity". */
export function formatCount(count: number): string {
	return messages().activities_count(count);
}

/** A week as its dates: "7–13 Dec", "28 Dec – 3 Jan", with `year` also "7–13 Dec 2025". */
function weekDates(from: CalendarDay, to: CalendarDay, year = false): string {
	const end = formatDate(to, year ? 'date' : 'day');
	if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}–${end}`;
	const start = formatDate(from, year && from.slice(0, 4) !== to.slice(0, 4) ? 'date' : 'day');
	return `${start} – ${end}`;
}

/**
 * The name of a period on its total: "This week", "Last week" or the dates, the month, the
 * year. Weeks and months carry no year: the year stands beside them.
 */
export function periodName(period: Period, today: CalendarDay): string {
	const m = messages();
	const { unit, from, to } = period;
	if (unit === 'year') return from.slice(0, 4);
	if (unit === 'month') return formatDate(from, 'month');
	const thisWeek = weekStart(today);
	if (from === thisWeek) return m.this_week;
	if (from === addDays(thisWeek, -7)) return m.last_week;
	return weekDates(from, to);
}

/** The same where the year does not stand beside it: "November 2025", "3–9 Nov 2025". */
export function periodTitle(period: Period, today: CalendarDay): string {
	const { unit, from, to } = period;
	if (unit === 'year' || from.slice(0, 4) === today.slice(0, 4)) return periodName(period, today);
	return unit === 'month' ? monthTitle(from, today) : weekDates(from, to, true);
}

/** "December", with the year when it is not this year. */
export const monthTitle = (month: CalendarDay, today: CalendarDay) =>
	formatDate(month, month.slice(0, 4) === today.slice(0, 4) ? 'month' : 'monthYear');

/** "Thursday 24 December 2026", for a dialog title and a row's spoken date. */
export const dayTitle = (day: CalendarDay) => formatDate(day, 'weekdayDateLong');

/** "Thu 24 Dec 2026", for a row outside the month list. */
export const dayShort = (day: CalendarDay) => formatDate(day, 'weekdayDate');

/** The short weekday, "Thu". */
export const weekdayShort = (day: CalendarDay) => formatDate(day, 'weekdayShort');

/** The text under a column: a weekday, a day number, or a month (one letter when narrow). */
export function columnLabel(unit: Unit, day: CalendarDay, wide: boolean): string {
	if (unit === 'week') return weekdayShort(day);
	if (unit === 'month') return String(Number(day.slice(8)));
	return formatDate(day, wide ? 'monthShort' : 'monthLetter');
}

/**
 * The accessible name of a block button. A day in a week or month: "Thursday 24 December, 2 h 27".
 * A month in a year: "June, 38 h 10".
 * An empty column is disabled and needs no name.
 */
export function blockButtonName(
	unit: Unit,
	from: CalendarDay,
	to: CalendarDay,
	minutes: number | null
): string {
	const toWord = unitWords().to;
	const time = formatTime(minutes);
	if (unit === 'year') {
		return `${formatDate(from, 'month')}, ${time}`;
	}
	if (from === to) {
		// A day button in a week or month view opens that day's activities.
		return `${formatDate(from, 'weekdayDayLong')}, ${time}`;
	}
	if (unit === 'month') {
		// Keep range names for callers that still have a multi-day span.
		const sameMonth = from.slice(0, 7) === to.slice(0, 7);
		const monthName = formatDate(to, 'month');
		if (sameMonth) {
			return `${Number(from.slice(8, 10))} ${toWord} ${Number(to.slice(8, 10))} ${monthName}, ${time}`;
		}
		return `${formatDate(from, 'day')} ${toWord} ${formatDate(to, 'day')}, ${time}`;
	}
	// Legacy multi-day week span; the page itself has no week view.
	return `${formatDate(from, 'weekdayDayLong')}, ${time}`;
}

/** Climbing in a column of its own: "550 m", or `--`. */
export const formatUp = (metres: number | null) =>
	metres === null ? '--' : `${formatNumber(metres)} m`;

/** A speed as the sport says it: "5:39 /km", "2:05 /500 m" or "28.4 km/h"; `--` when unknown. */
export function formatSpeed(sport: string, kmh: number | null): string {
	if (kmh === null || !(kmh > 0)) return '--';
	const known = getSport(sport);
	const metres = known.ok ? paceShownOver(known.value) : null;
	if (metres !== null) return formatPace(3600 / kmh, metres).replace(' min/', ' /');
	return `${formatNumber(kmh, 1, true)} km/h`;
}

/** The one number that says most about an activity: its distance, else its time. */
export const mainValue = (km: number | null, minutes: number | null) =>
	km === null ? formatTime(minutes) : formatDistance(km);

/** One total of the summary line: what shows, and what is read out. */
export type SummaryPart = Readonly<{ text: string; label: string }>;

/**
 * The line under the totals: "70.6 km", "575 m up", "4 activities". A value nothing measured
 * is left out; one that part of the activities lack gets a `+`, read out as "at least".
 */
export function summaryParts(
	/** The totals to write. */
	totals: Readonly<{ activities: number; distanceM: Total; elevationGainM: Total }>
): SummaryPart[] {
	const m = messages();
	if (!totals.activities) return [{ text: m.no_activities, label: m.no_activities }];
	/** One total; a plus sign shows that some activities have no value. */
	const part = (total: Total, text: string): SummaryPart[] =>
		total.sum === null
			? []
			: [total.missing ? { text: `${text}+`, label: m.at_least(text) } : { text, label: text }];
	const count = formatCount(totals.activities);
	return [
		...part(totals.distanceM, formatDistance((totals.distanceM.sum ?? 0) / 1000)),
		...part(totals.elevationGainM, formatClimbing(totals.elevationGainM.sum)),
		{ text: count, label: count }
	];
}
/** A total, and how many activities did not measure it. */
type Total = Readonly<{ sum: number | null; missing: number }>;

/** The main value in the least room, for inside a block: "70.6", "1:05". */
export const blockValue = (km: number | null, minutes: number | null) =>
	km === null ? shortHours(minutes) : formatDistance(km).replace(' km', '');
