// SPDX-License-Identifier: Apache-2.0

/** Start of an activity in the viewer's locale and time zone: "Tue, 15 Dec 2026, 18:04". */
export const formatWhen = (time: number, locale?: string, timeZone?: string) =>
	new Date(time).toLocaleString(locale, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone
	});

/** A calendar date without time: "15 Dec 2026". */
export const formatDay = (time: number, locale?: string, timeZone?: string) =>
	new Date(time).toLocaleDateString(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone
	});
