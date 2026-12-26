// SPDX-License-Identifier: Apache-2.0
/**
 * @file Judges after a ride how well each interval went.
 */

import { stepRoles } from './workout-steps';
import type { RunStep } from './workout-run';

/** One recorded second, as the finish screen reads it: the power, the prescribed watts, the step. */
export type ReviewSecond = Readonly<{
	/** The measured power in watts; null when not measured. */
	power: number | null;
	/** The power that was asked; null when none was. */
	target: number | null;
	/** The number of the step; null outside the workout. */
	step: number | null;
}>;

/** What one ridden interval came to, for the finish screen's list. */
export type IntervalReview = Readonly<{
	/** The prescribed step, and its number among the workout's intervals. */
	step: number;
	/** Its number among the intervals, counted from 1. */
	interval: number;
	/** Recorded seconds in this run of the step; 0 for one without a single second. */
	seconds: number;
	/** Mean power over the counted seconds; null when no second had a reading. */
	average: number | null;
	/** Mean prescribed watts over the same seconds, so a changed intensity counts. */
	target: number | null;
	/** average − target, rounded; null when either is missing. */
	gap: number | null;
	/** Within 5% or 8 W of the target; null when there is nothing to judge. */
	onTarget: boolean | null;
	/** The run ended before the step's whole length: skipped into, or finished early. */
	cutShort: boolean;
}>;

/** How a whole workout went. */
export type WorkoutReview = Readonly<{
	/** One row for each ridden interval. */
	rows: IntervalReview[];
	/**
	 * Efforts on target and efforts with a watt target; null when no interval had one, so the
	 * finish screen shows the average power instead of "x of y on target".
	 */
	onTarget: { count: number; total: number } | null;
}>;

/** One contiguous run of recorded seconds in the same step. */
type Run = Readonly<{ step: number; from: number; to: number }>;

/** Split per-second step indexes into contiguous runs; seconds without a step start none. */
function stepRuns(seconds: readonly ReviewSecond[]): Run[] {
	const runs: Run[] = [];
	let current: { step: number; from: number } | null = null;
	for (let i = 0; i <= seconds.length; i++) {
		const step = i < seconds.length ? seconds[i]!.step : null;
		if (current && step === current.step) continue;
		if (current) runs.push({ ...current, to: i });
		current = step === null ? null : { step, from: i };
	}
	return runs;
}

/** Seconds a run leaves out at its start: the trainer catching up, not the rider missing. */
const WARMUP_SECONDS = 10;
/** Only intervals longer than this leave out their start, in seconds. */
const WARMUP_MIN_SECONDS = 25;

/** On target within 5% of the target, and at least 8 W so an easy step does not nag. */
const onTarget = (average: number, target: number) =>
	Math.abs(average - target) <= Math.max(8, target * 0.05);

/** A complete interval may miss a second or two of recording; that does not cut it short. */
const MISSED_SECONDS = 2;

/**
 * What was ridden per interval, from the runs of steps in the recorded seconds — never from
 * the engine's log, which a step back rewrites. Each interval ridden twice has two rows; one
 * cut short is marked, and only an interval without a single second counts as skipped. A row's
 * average leaves out the first 10 s when the run has more than 25 s, and its target is the mean
 * of the prescribed watts over the same seconds.
 */
export function reviewWorkout(
	seconds: readonly ReviewSecond[],
	steps: readonly RunStep[],
	durations: readonly number[]
): WorkoutReview {
	const roles = stepRoles(steps) ?? [];
	const queues = new Map<number, Run[]>();
	for (const run of stepRuns(seconds)) queues.set(run.step, [...(queues.get(run.step) ?? []), run]);
	const rows: IntervalReview[] = [];
	steps.forEach((step, index) => {
		const role = roles[index];
		if (role?.kind !== 'work') return;
		const runs = queues.get(index) ?? [];
		if (!runs.length) {
			rows.push({
				step: index,
				interval: role.interval!,
				seconds: 0,
				average: null,
				target: null,
				gap: null,
				onTarget: null,
				cutShort: false
			});
			return;
		}
		for (const run of runs) {
			const length = run.to - run.from;
			const from = run.from + (length > WARMUP_MIN_SECONDS ? WARMUP_SECONDS : 0);
			let power = 0;
			let powerCount = 0;
			let target = 0;
			let targetCount = 0;
			for (let i = from; i < run.to; i++) {
				const second = seconds[i]!;
				if (second.power !== null) {
					power += second.power;
					powerCount++;
				}
				if (second.target !== null) {
					target += second.target;
					targetCount++;
				}
			}
			const average = powerCount ? power / powerCount : null;
			const mean = targetCount ? target / targetCount : null;
			rows.push({
				step: index,
				interval: role.interval!,
				seconds: length,
				average,
				target: mean,
				gap: average !== null && mean !== null ? Math.round(average - mean) : null,
				onTarget: average !== null && mean !== null ? onTarget(average, mean) : null,
				cutShort: length + MISSED_SECONDS < (durations[index] ?? step.seconds)
			});
		}
	});
	const judged = rows.filter((row) => row.target !== null);
	// A skipped interval still counts as asked for: seven intervals with one skipped is "6 of 7".
	const skipped = rows.filter((row) => row.seconds === 0).length;
	return {
		rows,
		onTarget: judged.length
			? {
					count: judged.filter((row) => row.onTarget && !row.cutShort).length,
					total: judged.length + skipped
				}
			: null
	};
}
