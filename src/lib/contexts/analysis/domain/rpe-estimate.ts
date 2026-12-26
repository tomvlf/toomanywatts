// SPDX-License-Identifier: Apache-2.0
/**
 * @file Guesses how hard a session felt, as a first suggestion.
 */

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Minutes above 105% of threshold that make a session at least "very hard" (CR-10 7). */
export const HIGH_ZONE_MINUTES = 10;

/**
 * Coggan's power levels by intensity factor, as upper bounds, mapped onto Borg's CR-10:
 * active recovery under 0.56 is 1, endurance under 0.76 is 3, tempo under 0.91 is 4,
 * threshold under 1.06 is 6, VO2max under 1.21 is 8, anything harder is 9.
 */
const LEVELS: readonly (readonly [number, number])[] = [
	[0.56, 1],
	[0.76, 3],
	[0.91, 4],
	[1.06, 6],
	[1.21, 8]
];

/**
 * A first guess at a session's CR-10 rating, for the athlete to accept or change; never a
 * saved rating. The intensity factor follows from the load points (100 an hour at threshold):
 * IF = sqrt(TSS / (hours x 100)). Ten or more minutes above 105% of threshold make it at
 * least 7. Null without a positive load and duration: there is nothing to guess from.
 */
export function guessSessionRpe(
	tss: number | null | undefined,
	durationMinutes: number | null | undefined,
	highZoneMinutes: number | null | undefined
): number | null {
	if (typeof tss !== 'number' || !Number.isFinite(tss) || tss <= 0) return null;
	if (typeof durationMinutes !== 'number' || !Number.isFinite(durationMinutes)) return null;
	if (durationMinutes <= 0) return null;
	const intensity = Math.sqrt(tss / ((durationMinutes / 60) * 100));
	const level = LEVELS.find(([below]) => intensity < below)?.[1] ?? 9;
	return typeof highZoneMinutes === 'number' && highZoneMinutes >= HIGH_ZONE_MINUTES
		? Math.max(level, 7)
		: level;
}
