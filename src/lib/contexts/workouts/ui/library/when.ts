// SPDX-License-Identifier: Apache-2.0
// Format a recordedAt timestamp as a human-readable "when" for the Recent list.
// Today, yesterday, the weekday within six days, then the date.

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
	const today = startOfDay(now);
	const thatDay = startOfDay(recordedAt);
	const daysAgo = Math.round((today - thatDay) / DAY_MS);

	if (daysAgo <= 0) return 'today';
	if (daysAgo === 1) return 'yesterday';
	if (daysAgo < 7) {
		return new Date(recordedAt).toLocaleDateString('en-GB', { weekday: 'long' });
	}
	return new Date(recordedAt).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short'
	});
}
