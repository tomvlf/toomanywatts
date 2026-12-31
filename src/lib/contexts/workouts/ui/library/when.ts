// SPDX-License-Identifier: Apache-2.0
import { formatDate } from '$lib/shared-kernel/format';
import { messages } from '../messages';
// Format a recordedAt timestamp as a human-readable "when" for the Recent list.
// Today, yesterday, the weekday within six days, then the date.

/** One day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of the local day for a timestamp. */
function startOfDay(timestamp: number): number {
	const date = new Date(timestamp);
	date.setHours(0, 0, 0, 0);
	return date.getTime();
}

/**
 * Format a timestamp as "today", "yesterday", a weekday name within six days,
 * or a short date. `now` is injectable for tests.
 */
export function when(recordedAt: number, now: number = Date.now()): string {
	const m = messages();
	const today = startOfDay(now);
	const thatDay = startOfDay(recordedAt);
	const daysAgo = Math.round((today - thatDay) / DAY_MS);

	if (daysAgo <= 0) return m.today;
	if (daysAgo === 1) return m.yesterday;
	return formatDate(recordedAt, daysAgo < 7 ? 'weekday' : 'day');
}
