// SPDX-License-Identifier: Apache-2.0
// The app's one way to write a date, a duration and a large number, in the active locale's own
// words and order. English keeps its fixed en-GB forms whatever the browser's region; French and
// Dutch follow their own CLDR conventions. Clocks, paces and distances stand in units.ts.
// tests/agentic/one-ride.test.ts keeps other formatters out.

import { getLocale, intlTag, unitWords } from './locale';

/** One day in milliseconds, to turn a day number into a moment. */
const DAY_MS = 86_400_000;

/** Every way the app writes a date, with an example of each (English forms). */
const FORMS = {
	/** "Thursday" */
	weekday: { weekday: 'long' },
	/** "Thu" */
	weekdayShort: { weekday: 'short' },
	/** "February" */
	month: { month: 'long' },
	/** "Feb" */
	monthShort: { month: 'short' },
	/** "F" */
	monthLetter: { month: 'narrow' },
	/** "February 2027" */
	monthYear: { month: 'long', year: 'numeric' },
	/** "4 Feb" */
	day: { day: 'numeric', month: 'short' },
	/** "4 February" */
	dayLong: { day: 'numeric', month: 'long' },
	/** "4 Feb 2027" */
	date: { day: 'numeric', month: 'short', year: 'numeric' },
	/** "4 February 2027" */
	dateLong: { day: 'numeric', month: 'long', year: 'numeric' },
	/** "Thu 4 Feb" */
	weekdayDay: { weekday: 'short', day: 'numeric', month: 'short' },
	/** "Thu 4 Feb 2027" */
	weekdayDate: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
	/** "Thursday 4 February" */
	weekdayDayLong: { weekday: 'long', day: 'numeric', month: 'long' },
	/** "Thursday 4 February 2027" */
	weekdayDateLong: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
/** The name of one of those ways. */
export type DateForm = keyof typeof FORMS;

/** Formatters made so far, by locale, form and time zone: making one is slow, using it is fast. */
const formats = new Map<string, Intl.DateTimeFormat>();
/** Get the formatter for a form and time zone in the active locale, making it only once. */
function format(form: DateForm | 'time', timeZone?: string): Intl.DateTimeFormat {
	const tag = intlTag(getLocale());
	const key = `${tag} ${form} ${timeZone ?? ''}`;
	let found = formats.get(key);
	if (!found) {
		const options: Intl.DateTimeFormatOptions =
			form === 'time' ? { hour: '2-digit', minute: '2-digit' } : FORMS[form];
		found = new Intl.DateTimeFormat(tag, { ...options, timeZone });
		formats.set(key, found);
	}
	return found;
}

/**
 * A date in words. A text such as "2027-02-04" is a calendar day and stays that day everywhere; a
 * number is a moment in ms, read in the viewer's time zone unless one is given. "--" when unknown.
 */
export function formatDate(
	when: string | number | null | undefined,
	form: DateForm = 'date',
	timeZone?: string
): string {
	const day = typeof when === 'string';
	const at = day ? Date.parse(`${when}T12:00:00Z`) : when;
	if (at == null || !Number.isFinite(at)) return '--';
	// en-GB puts a comma after a short weekday and none after a long one; the app never does.
	// French and Dutch write no comma in these forms either, so the strip is safe for all.
	return format(form, day ? 'UTC' : timeZone)
		.format(at)
		.replace(',', '');
}

/** A date from a day number (days since 1970), as the load series counts them. */
export const formatDayNumber = (day: number, form: DateForm = 'date') =>
	formatDate(day * DAY_MS, form, 'UTC');

/** A moment with its time: "4 Feb 2027, 18:04". */
export const formatDateTime = (at: number, form: DateForm = 'date', timeZone?: string) =>
	`${formatDate(at, form, timeZone)}, ${format('time', timeZone).format(at)}`;

/** A clock time in words: "18:04", in the viewer's time zone unless one is given. */
export const formatTime = (at: number, timeZone?: string) => format('time', timeZone).format(at);

/** Whole hours and minutes, rounded before the split so 119.7 minutes is 2 h, never "1 h 60". */
function split(minutes: number) {
	const whole = Math.round(minutes);
	return { h: Math.floor(whole / 60), m: whole % 60 };
}
/** At least two digits: 5 becomes "05". */
const two = (value: number) => String(value).padStart(2, '0');

/** Minutes as the app says them: "45 min", "4 h", "6 h 58", "--" when unknown. */
export function hours(minutes: number | null | undefined): string {
	if (minutes == null || !Number.isFinite(minutes)) return '--';
	const { hour, minute } = unitWords();
	const { h, m } = split(minutes);
	if (!h) return `${m} ${minute}`;
	return m ? `${h} ${hour} ${two(m)}` : `${h} ${hour}`;
}

/** The same in the least room, for a day's column: "45", "6:58", "--" when unknown. */
export function shortHours(minutes: number | null | undefined): string {
	if (minutes == null || !Number.isFinite(minutes)) return '--';
	const { h, m } = split(minutes);
	return h ? `${h}:${two(m)}` : `${m}`;
}

// Making a formatter costs far more than using it, and a table formats a thousand numbers.
const numbers = new Map<string, Intl.NumberFormat>();

/** A number with its thousands apart: "1,305", or with `digits` decimals at most (`fixed`: always). */
export function formatNumber(value: number, digits = 0, fixed = false): string {
	const tag = intlTag(getLocale());
	const key = `${tag} ${digits} ${fixed}`;
	let found = numbers.get(key);
	if (!found) {
		found = new Intl.NumberFormat(tag, {
			minimumFractionDigits: fixed ? digits : 0,
			maximumFractionDigits: digits
		});
		numbers.set(key, found);
	}
	return found.format(value);
}

/**
 * A distance in kilometres without its unit: "42", "8.4", "120". One decimal below 100 km, and none
 * when there is nothing behind it.
 */
export function formatKm(metres: number): string {
	const km = metres / 1000;
	return formatNumber(km, km < 100 ? 1 : 0);
}

/** A part of a road, counted from its start: "12 to 34.5 km". */
export const formatKmRange = (fromM: number, toM: number): string =>
	`${formatKm(fromM)} ${unitWords().to} ${formatKm(toM)} km`;
