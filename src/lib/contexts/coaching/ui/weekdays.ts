// SPDX-License-Identifier: Apache-2.0
/**
 * @file The days of the week, in the order they stand on screen.
 */

/** The week from Monday; `weekday` is the planner's index, where Sunday is zero. */
export const WEEK = [
	{ label: 'Monday', weekday: 1 },
	{ label: 'Tuesday', weekday: 2 },
	{ label: 'Wednesday', weekday: 3 },
	{ label: 'Thursday', weekday: 4 },
	{ label: 'Friday', weekday: 5 },
	{ label: 'Saturday', weekday: 6 },
	{ label: 'Sunday', weekday: 0 }
] as const;
