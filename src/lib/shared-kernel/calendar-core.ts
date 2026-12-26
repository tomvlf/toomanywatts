// SPDX-License-Identifier: Apache-2.0

/**
 * Shared calendar core (GB 1.2).
 *
 * Goal-based planning uses the athlete's local timezone; legacy planning uses
 * UTC day labels. This module provides timezone-aware arithmetic across DST
 * and midnight, not fixed 24-hour assumptions. Missing or invalid zones
 * produce an explicit error, never a silent UTC fallback.
 *
 * Pure functions only — no clock reads, no locale dependencies beyond the
 * IANA timezone database provided by the runtime.
 */

/**
 * One ordinary day in milliseconds (24 hours). Days on which the clocks change are shorter or
 * longer, so this is only used where that cannot matter.
 */
const DAY_MS = 86_400_000;

/** An ISO calendar day string, e.g. '2026-12-21'. */
export type CalendarDay = string;

/** Result of a timezone validation. */
export type TimeZoneValidation = { ok: true; timeZone: string } | { ok: false; error: string };

/**
 * One formatter per zone. Building one costs far more than using it, and planning a season
 * asks for thousands of days. The reader's zone and the plans' zones are the only keys.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();
/** Get the formatter of a time zone, making it only the first time it is asked for. */
function formatter(timeZone: string): Intl.DateTimeFormat {
	let found = formatters.get(timeZone);
	if (!found) {
		// The runtime throws RangeError for invalid IANA names.
		found = new Intl.DateTimeFormat('en-US', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23'
		});
		formatters.set(timeZone, found);
	}
	return found;
}

/**
 * Validate an IANA timezone name. Returns an explicit error for missing or
 * invalid zones — never a silent UTC fallback.
 */
export function validateTimeZone(timeZone: string | null | undefined): TimeZoneValidation {
	if (!timeZone || typeof timeZone !== 'string' || timeZone.trim() === '') {
		return { ok: false, error: 'Timezone is required for goal-based planning.' };
	}
	try {
		formatter(timeZone);
		return { ok: true, timeZone: timeZone.trim() };
	} catch {
		return { ok: false, error: `Invalid IANA timezone: ${timeZone}` };
	}
}

/**
 * Convert an epoch timestamp to a calendar day string in the given timezone.
 * Uses the runtime's IANA database for correct DST handling.
 */
export function epochToCalendarDay(epochMs: number, timeZone: string): CalendarDay {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	const parts = formatter(validation.timeZone).formatToParts(new Date(epochMs));
	const year = parts.find((p) => p.type === 'year')!.value;
	const month = parts.find((p) => p.type === 'month')!.value;
	const day = parts.find((p) => p.type === 'day')!.value;
	return `${year}-${month}-${day}`;
}

/**
 * Convert a calendar day string to the epoch timestamp of its start (midnight)
 * in the given timezone. Where the clocks change at midnight, a repeated
 * midnight counts from its first pass and a skipped one from the first
 * instant that exists.
 */
export function calendarDayToEpoch(day: CalendarDay, timeZone: string): number {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	const [year, month, dayNum] = day.split('-').map(Number);
	const midnight = Date.UTC(year, month - 1, dayNum, 0, 0, 0);
	/** How far this time zone is from world time at a moment, in milliseconds. */
	const offset = (at: number) => getTimeZoneOffsetMs(at, validation.timeZone);
	// The offset differs on either side of a clock change, so try the one before and after.
	const starts = [offset(midnight - DAY_MS), offset(midnight + DAY_MS)].map((ms) => midnight - ms);
	const real = starts.filter((start) => start + offset(start) === midnight);
	return real.length ? Math.min(...real) : Math.max(...starts);
}

/**
 * Get the timezone offset in milliseconds at a given UTC instant.
 * Positive values mean the zone is ahead of UTC (e.g. Europe/Amsterdam = +3600000 in winter).
 */
export function getTimeZoneOffsetMs(epochMs: number, timeZone: string): number {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	const parts = formatter(validation.timeZone).formatToParts(new Date(epochMs));
	/** One part of the date, such as the hour, as a number. */
	const get = (type: string) => parseInt(parts.find((p) => p.type === type)!.value, 10);
	const asUTC = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second')
	);
	return asUTC - epochMs;
}

/**
 * The calendar day n days after this one. The same in every zone: it adds days to the date
 * itself, not to an instant, which would break on the 23 and 25-hour days of a clock change.
 */
export function addDaysToCalendarDay(day: CalendarDay, days: number): CalendarDay {
	const [year, month, dayNum] = day.split('-').map(Number);
	// Use UTC noon to avoid any DST edge cases in date construction.
	const target = new Date(Date.UTC(year, month - 1, dayNum + days, 12, 0, 0));
	const y = target.getUTCFullYear();
	const m = String(target.getUTCMonth() + 1).padStart(2, '0');
	const d = String(target.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

/**
 * Difference in calendar days between two day strings (b - a).
 * Positive when b is after a. The same in every zone, whatever the clocks do.
 */
export function calendarDayDiff(a: CalendarDay, b: CalendarDay): number {
	/** The day as a moment in world time, so clock changes do not matter. */
	const utc = (day: CalendarDay) => {
		const [year, month, dayNum] = day.split('-').map(Number);
		return Date.UTC(year, month - 1, dayNum);
	};
	return (utc(b) - utc(a)) / DAY_MS;
}

/**
 * Get the weekday (0 = Sunday, 6 = Saturday) of a calendar day.
 * A date has the same weekday in every zone, so this never goes through an epoch.
 */
export function calendarDayWeekday(day: CalendarDay): number {
	const [year, month, dayNum] = day.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, dayNum, 12, 0, 0)).getUTCDay();
}

/**
 * Check if a calendar day string is valid (YYYY-MM-DD format and real date).
 */
export function isValidCalendarDay(day: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
	const [year, month, dayNum] = day.split('-').map(Number);
	const date = new Date(Date.UTC(year, month - 1, dayNum));
	return (
		date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === dayNum
	);
}
