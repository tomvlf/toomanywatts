// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides whether the date of an activity can be right. A bike computer with a wrong clock can
 * date a ride in 1989 or 2031, and one such ride would ruin every figure that runs over the days.
 */

/** The first day a sports computer can have recorded a ride. */
const EARLIEST = Date.UTC(1990, 0, 1);
/** Room for a ride that a device dated in a time zone ahead of this one. */
const DAY_MS = 86_400_000;

/** Whether an activity can have started at this moment: not before 1990, not after tomorrow. */
export const isBelievable = (at: number | null | undefined, now: number): at is number =>
	typeof at === 'number' && at >= EARLIEST && at <= now + DAY_MS;
