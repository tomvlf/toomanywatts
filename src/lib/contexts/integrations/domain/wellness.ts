// SPDX-License-Identifier: Apache-2.0
/**
 * @file Sleep, resting heart rate and heart rate variability from Intervals.icu.
 */

import { addDays, type Day } from './history';

/** How far back the first wellness sync reaches. */
export const WELLNESS_DAYS = 60;

/**
 * One day's objective overnight values from Intervals.icu: resting heart rate, HRV (rMSSD,
 * ms), sleep time and Intervals.icu's sleep score. Null when the day has none. The
 * subjective fields (soreness, fatigue, stress, mood) are never read: their scale is not
 * documented, so a reading could flip its meaning.
 */
export type RemoteWellness = Readonly<{
	/** The day of waking up. */
	day: Day;
	/** Heartbeats per minute at rest. */
	restingHr: number | null;
	/** Heart rate variability: how much the time between heartbeats varies, in milliseconds. */
	hrv: number | null;
	/** Seconds asleep. */
	sleepSeconds: number | null;
	/** The website's own judgement of the night. */
	sleepScore: number | null;
}>;

/** How many days are read again each time: a watch may sync its nights days later. */
const RECHECK_DAYS = 7;

/**
 * The first day to ask for: the last seven days again, or from the newest stored day on when that
 * is longer ago. At most the last 60 days, which the first run reads.
 */
export function wellnessFrom(today: Day, newestStored: Day | null): Day {
	const first = addDays(today, -(WELLNESS_DAYS - 1));
	if (!newestStored) return first;
	const recent = addDays(today, -(RECHECK_DAYS - 1));
	const from = newestStored < recent ? newestStored : recent;
	return from < first ? first : from;
}
