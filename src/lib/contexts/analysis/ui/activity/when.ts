// SPDX-License-Identifier: Apache-2.0

/** Start of an activity in the viewer's locale and time zone: "Tue 15 Dec 2026, 18:04". */
export function formatWhen(time: number, locale?: string, timeZone?: string): string {
	const parts = new Intl.DateTimeFormat(locale, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone
	}).formatToParts(time);
	// The weekday belongs to its date: no comma between them, only before the time.
	return parts
		.map(({ type, value }, i) =>
			type === 'literal' && parts[i - 1]?.type === 'weekday' ? value.replace(',', '') : value
		)
		.join('');
}

/** A calendar date without time: "15 Dec 2026". */
export const formatDay = (time: number, locale?: string, timeZone?: string) =>
	new Date(time).toLocaleDateString(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone
	});
