// SPDX-License-Identifier: Apache-2.0
// All plan boundaries use UTC midnight so daylight saving changes never shorten a day.
const DAY = 86_400_000;

/** Parse a YYYY-MM-DD plan date to epoch milliseconds, rejecting dates the parser rolls forward. */
export function dateTimestamp(value: string): number | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const timestamp = Date.parse(`${value}T00:00:00Z`);
	return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
		? timestamp
		: null;
}

/** Count signed calendar days between validated dates, excluding the end date. */
export const daysBetween = (from: string, to: string): number =>
	(Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY;

/** Shift a validated date by whole days for schedule boundaries and guardrail windows. */
export const addDays = (date: string, days: number): string =>
	new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Map a plan date to the availability key (Sunday = 0), not the browser's local weekday. */
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();
