// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes a small copy of an activity for lists, without the long curves. Reading thousands of full
 * activities would be slow on a phone.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type { Performance, Recording } from './model';

/** What makes a stored activity heavy: a list of points for each curve. */
const CURVES = [
	'powerCurve',
	'paceCurve',
	'hrCurve',
	'hrPower',
	'hrSpeed',
	'bestEfforts',
	'distanceEfforts'
] as const;
/** The name of one curve. */
type Curve = (typeof CURVES)[number];
/** A mark that no real value has, so a mistake shows up while programming. */
declare const notRead: unique symbol;
/** A curve a summary leaves out. Using one, or passing a summary as a full activity, is a type error. */
type NotRead = Readonly<{ [notRead]: true }>;

/** Bump when a summary's fields change: stored summaries of another shape are made again. */
export const SUMMARY_SHAPE = 1;

/** One stored activity without its curves: what lists, load and history read of thousands. */
export type RecordingSummary = Readonly<
	Omit<Recording, 'performance' | 'samples' | 'swim'> & {
		performance?: Omit<Performance, Curve> & { [K in Curve]?: NotRead };
		/** The two curve values lists and estimates need, in watts; null when not measured. */
		bestFiveSecondWatts: number | null;
		/** The best average power over 20 minutes, in watts. */
		bestTwentyMinuteWatts: number | null;
	}
>;

/** A copy without the second-by-second measurements and the pool lengths. */
function withoutDetails<T extends { samples?: unknown; swim?: unknown }>(
	row: T
): Omit<T, 'samples' | 'swim'> {
	const kept = { ...row };
	delete kept.samples;
	delete kept.swim;
	return kept;
}

/** Leave the curves, the pool lengths and any inline samples out of one activity. */
export function summarizeRecording(recording: Recording): RecordingSummary {
	const { performance, ...rest } = recording;
	/** The best average power for this many seconds; null when unknown. */
	const best = (duration: number) =>
		performance?.powerCurve?.find(({ seconds }) => seconds === duration)?.value ?? null;
	const summary = {
		...withoutDetails(rest),
		bestFiveSecondWatts: best(5),
		bestTwentyMinuteWatts: best(1200)
	};
	if (!performance) return summary;
	const measured: Record<string, unknown> = { ...performance };
	for (const curve of CURVES) delete measured[curve];
	return { ...summary, performance: measured as RecordingSummary['performance'] };
}

/** The dated, non-simulated activities of one sport in a period, both ends included. */
export const recordedBetween = (
	rows: readonly RecordingSummary[],
	sport: string,
	from: number,
	to: number
): RecordingSummary[] =>
	rows.filter(
		(row) =>
			!row.simulated &&
			typeof row.recordedAt === 'number' &&
			row.recordedAt >= from &&
			row.recordedAt <= to &&
			sportId(row.sport ?? 'ride') === sport
	);
