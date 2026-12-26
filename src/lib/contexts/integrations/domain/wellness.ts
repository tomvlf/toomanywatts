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

/**
 * The first day to ask for: the newest stored day again (a watch may sync a night late),
 * or the last 60 days on the first run. Never after today.
 */
export function wellnessFrom(today: Day, newestStored: Day | null): Day {
	const first = addDays(today, -(WELLNESS_DAYS - 1));
	if (!newestStored) return first;
	if (newestStored > today) return today;
	return newestStored < first ? first : newestStored;
}
