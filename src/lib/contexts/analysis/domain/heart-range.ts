// SPDX-License-Identifier: Apache-2.0
import type { HeartRange } from '$lib/shared-kernel/load-math';
import type { MorningReading } from './morning';
import type { RecordingSummary } from './recording-summary';

/**
 * The athlete's resting and maximum heart rate, for scoring activities by heart rate. Both are
 * measured, never assumed from age: without either there is no range and the score uses threshold
 * heart rate alone. One range serves every activity, whatever its date: the score is scaled to
 * threshold heart rate, so a few beats either way barely move it. Sources and labels:
 * docs/coach-evidence.md.
 */

/** The resting heart rate is the median of this many newest overnight readings. */
export const RESTING_READINGS = 60;
/** Fewer readings than this say too little. */
export const MIN_RESTING_READINGS = 7;
/** An activity's peak is its best mean over this many seconds, so one stray beat cannot set it. */
export const PEAK_HR_SECONDS = 30;
/** Heart rates above this are taken for a sensor fault. */
export const HIGHEST_PLAUSIBLE_HR = 220;
/** Activities are scored again once the range moved this many bpm from the one they used. */
export const HEART_RANGE_TOLERANCE = 5;

const median = (values: readonly number[]) => {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = sorted.length >> 1;
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/**
 * Resting heart rate from the newest overnight readings, and maximum heart rate as the second
 * highest peak of all activities, so one activity with a faulty sensor cannot set it. Null when
 * either is unknown or they contradict each other.
 */
export function heartRange(
	rows: readonly RecordingSummary[],
	mornings: readonly MorningReading[]
): HeartRange | null {
	const readings = [...mornings]
		.sort((a, b) => b.id.localeCompare(a.id))
		.flatMap(({ restingHr }) => restingHr ?? [])
		.slice(0, RESTING_READINGS);
	const max = rows
		.flatMap((row) => (row.simulated ? [] : (row.performance?.peakHr ?? [])))
		.filter((peak) => peak <= HIGHEST_PLAUSIBLE_HR)
		.sort((a, b) => b - a)[1];
	if (readings.length < MIN_RESTING_READINGS || max === undefined) return null;
	const range = { resting: Math.round(median(readings)), max: Math.round(max) };
	return range.resting < range.max ? range : null;
}

/** Whether an activity scored by heart rate used a clearly different range, or none. */
export function scoredWithAnotherRange(row: RecordingSummary, range: HeartRange | null): boolean {
	if (row.loadMethod !== 'hrTSS' || !row.analysis) return false;
	const used = row.analysis.heartRange ?? null;
	if (!used || !range) return used !== range;
	return (
		Math.abs(used.resting - range.resting) >= HEART_RANGE_TOLERANCE ||
		Math.abs(used.max - range.max) >= HEART_RANGE_TOLERANCE
	);
}
