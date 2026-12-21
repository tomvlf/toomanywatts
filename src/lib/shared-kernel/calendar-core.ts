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

const DAY_MS = 86_400_000;

/** An ISO calendar day string, e.g. '2026-12-21'. */
export type CalendarDay = string;

/** Result of a timezone validation. */
export type TimeZoneValidation =
	| { ok: true; timeZone: string }
	| { ok: false; error: string };

/**
 * Validate an IANA timezone name. Returns an explicit error for missing or
 * invalid zones — never a silent UTC fallback.
 */
export function validateTimeZone(timeZone: string | null | undefined): TimeZoneValidation {
	if (!timeZone || typeof timeZone !== 'string' || timeZone.trim() === '') {
		return { ok: false, error: 'Timezone is required for goal-based planning.' };
	}
	try {
		// The runtime throws RangeError for invalid IANA names.
		new Intl.DateTimeFormat('en-US', { timeZone }).format();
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
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: validation.timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(new Date(epochMs));
	const year = parts.find((p) => p.type === 'year')!.value;
	const month = parts.find((p) => p.type === 'month')!.value;
	const day = parts.find((p) => p.type === 'day')!.value;
	return `${year}-${month}-${day}`;
}

/**
 * Convert a calendar day string to the epoch timestamp of its start (midnight)
 * in the given timezone. Handles DST: midnight may not exist on some days in
 * some zones; the runtime resolves to the first valid instant.
 */
export function calendarDayToEpoch(day: CalendarDay, timeZone: string): number {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	// Parse as UTC noon to avoid DST edge cases, then adjust to local midnight.
	const [year, month, dayNum] = day.split('-').map(Number);
	// Use the runtime to find the correct UTC offset for this local midnight.
	const utcNoon = Date.UTC(year, month - 1, dayNum, 12, 0, 0);
	// Find the offset at UTC noon, then compute local midnight.
	const offsetMs = getTimeZoneOffsetMs(utcNoon, validation.timeZone);
	return Date.UTC(year, month - 1, dayNum, 0, 0, 0) - offsetMs;
}

/**
 * Get the timezone offset in milliseconds at a given UTC instant.
 * Positive values mean the zone is ahead of UTC (e.g. Europe/Amsterdam = +3600000 in winter).
 */
export function getTimeZoneOffsetMs(epochMs: number, timeZone: string): number {
	const validation = validateTimeZone(timeZone);
	if (!validation.ok) throw new Error(validation.error);
	const dtf = new Intl.DateTimeFormat('en-US', {
		timeZone: validation.timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hour12: false
	});
	const parts = dtf.formatToParts(new Date(epochMs));
	const get = (type: string) => parseInt(parts.find((p) => p.type === type)!.value, 10);
	const asUTC = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour') === 24 ? 0 : get('hour'),
		get('minute'),
		get('second')
	);
	return asUTC - epochMs;
}

/**
 * Add days to a calendar day string, timezone-aware across DST boundaries.
 * Returns the calendar day string n days after the input in the given zone.
 * Calendar day arithmetic is zone-independent: we add days to the date
 * components directly, not via epoch milliseconds (which would break on
 * 23/25-hour DST days).
 */
export function addDaysToCalendarDay(
	day: CalendarDay,
	days: number,
	_timeZone: string
): CalendarDay {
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
 * Positive when b is after a. Timezone-aware across DST.
 */
export function calendarDayDiff(a: CalendarDay, b: CalendarDay, timeZone: string): number {
	const epochA = calendarDayToEpoch(a, timeZone);
	const epochB = calendarDayToEpoch(b, timeZone);
	// Round to nearest day to handle DST shifts (23/25-hour days).
	return Math.round((epochB - epochA) / DAY_MS);
}

/**
 * Get the weekday (0 = Sunday, 6 = Saturday) for a calendar day in a timezone.
 */
export function calendarDayWeekday(day: CalendarDay, timeZone: string): number {
	const epoch = calendarDayToEpoch(day, timeZone);
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		weekday: 'short'
	}).formatToParts(new Date(epoch));
	const weekdayMap: Record<string, number> = {
		Sun: 0,
		Mon: 1,
		Tue: 2,
		Wed: 3,
		Thu: 4,
		Fri: 5,
		Sat: 6
	};
	return weekdayMap[parts.find((p) => p.type === 'weekday')!.value]!;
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
