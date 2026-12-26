// SPDX-License-Identifier: Apache-2.0
/**
 * @file What a watch measured at night: rest, sleep and the time between heartbeats.
 */

/** Where a morning reading came from; only Intervals.icu supplies them so far. */
export type MorningSource = 'intervals.icu';

/**
 * Objective overnight readings for one local day, as a watch or app reported them. Each
 * value is null when it was not measured or out of its plausible range; the Hooper check-in
 * stays a separate, subjective record the athlete enters here.
 */
export type MorningReading = Readonly<{
	/** The athlete's local day `YYYY-MM-DD`. */
	id: string;
	/** Which service gave it. */
	source: MorningSource;
	/** When this reading was stored, epoch ms. */
	at: number;
	/** Heartbeats per minute at rest; null when not measured. */
	restingHr: number | null;
	/** Heart rate variability as rMSSD, ms. */
	hrv: number | null;
	/** Seconds of sleep; null when not measured. */
	sleepSeconds: number | null;
	/** The source's own 0-100 sleep score. */
	sleepScore: number | null;
}>;

/** Plausible ranges; anything outside is a reading error, kept as null. */
export const MORNING_RANGES = {
	restingHr: { min: 30, max: 120 },
	hrv: { min: 5, max: 300 },
	sleepSeconds: { min: 0, max: 86_400 },
	sleepScore: { min: 0, max: 100 }
} as const;

/** The value when it can be real; null otherwise. */
const inRange = (value: unknown, { min, max }: { min: number; max: number }) =>
	typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
		? value
		: null;

/**
 * Keep one day's readings with every value in range, or null when the day is not a real
 * date or nothing in range is left: an empty day is not stored as a day of zeros.
 */
export function cleanMorningReading(
	reading: Omit<MorningReading, 'at'> & { at?: number },
	at: number
): MorningReading | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(reading.id) || Number.isNaN(Date.parse(reading.id))) return null;
	const restingHr = inRange(reading.restingHr, MORNING_RANGES.restingHr);
	const hrv = inRange(reading.hrv, MORNING_RANGES.hrv);
	const sleepSeconds = inRange(reading.sleepSeconds, MORNING_RANGES.sleepSeconds);
	const sleepScore = inRange(reading.sleepScore, MORNING_RANGES.sleepScore);
	if ([restingHr, hrv, sleepSeconds, sleepScore].every((value) => value === null)) return null;
	return {
		id: reading.id,
		source: reading.source,
		at,
		restingHr: restingHr === null ? null : Math.round(restingHr),
		hrv,
		sleepSeconds: sleepSeconds === null ? null : Math.round(sleepSeconds),
		sleepScore
	};
}

/** True when two readings of a day carry the same values, whenever they were stored. */
export const sameReading = (a: MorningReading, b: MorningReading) =>
	a.source === b.source &&
	a.restingHr === b.restingHr &&
	a.hrv === b.hrv &&
	a.sleepSeconds === b.sleepSeconds &&
	a.sleepScore === b.sleepScore;
