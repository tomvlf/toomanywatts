// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the averages of each part of a workout.
 */

import type { Observation } from '../model';

/** Measured averages over one lap's recorded seconds; a channel never measured stays null. */
export type LapStats = Readonly<{
	/** Recorded seconds the lap covered; paused or missed ticks add none. */
	seconds: number;
	/** Average power, in watts; null when not measured. */
	avgPower: number | null;
	/** Highest power, in watts; null when not measured. */
	maxPower: number | null;
	/** Average heart rate; null when not measured. */
	avgHr: number | null;
	/** Average turns of the pedals per minute; null when not measured. */
	avgCadence: number | null;
	/** Mean prescribed watts over seconds that had a watt target. */
	avgTarget: number | null;
	/** Share of the lap's seconds with a power reading, 0..1. */
	powerCoverage: number;
}>;

/** One contiguous run of samples in the same step, as sample indexes [from, to). */
export type StepRun = Readonly<{ step: number; from: number; to: number }>;

/** Split per-sample step indexes into contiguous runs; seconds without a step start none. */
export function stepRuns(steps: readonly (number | null)[]): StepRun[] {
	const runs: StepRun[] = [];
	let current: { step: number; from: number } | null = null;
	for (let i = 0; i <= steps.length; i++) {
		const step = i < steps.length ? steps[i] : null;
		if (current && step === current.step) continue;
		if (current) runs.push({ ...current, to: i });
		current = step === null ? null : { step, from: i };
	}
	return runs;
}

/**
 * Match laps, in ride order, to the runs of samples recorded in their step. Each lap takes
 * the next unused run of its step, so a step restarted with "back" maps each lap to its own
 * time. A lap with no recorded second (skipped at once, or before recording) gets null.
 */
export function matchLaps(
	lapSteps: readonly number[],
	runs: readonly StepRun[]
): (StepRun | null)[] {
	const queues = new Map<number, StepRun[]>();
	for (const run of runs) {
		const queue = queues.get(run.step) ?? [];
		queue.push(run);
		queues.set(run.step, queue);
	}
	return lapSteps.map((step) => queues.get(step)?.shift() ?? null);
}

/** The average; null when there is nothing to average. */
const mean = (sum: number, count: number) => (count ? sum / count : null);

/** Measured averages of one sample range; never fills a missing reading with zero. */
export function rangeStats(
	samples: readonly Observation[],
	targets: readonly (number | null)[] | undefined,
	from: number,
	to: number
): LapStats {
	let power = 0,
		powerCount = 0,
		max: number | null = null,
		hr = 0,
		hrCount = 0,
		cadence = 0,
		cadenceCount = 0,
		target = 0,
		targetCount = 0;
	for (let i = from; i < to; i++) {
		const sample = samples[i];
		if (sample.power !== null) {
			power += sample.power;
			powerCount++;
			if (max === null || sample.power > max) max = sample.power;
		}
		if (sample.hr !== null) {
			hr += sample.hr;
			hrCount++;
		}
		if (sample.cadence !== null) {
			cadence += sample.cadence;
			cadenceCount++;
		}
		const prescribed = targets?.[i] ?? null;
		if (prescribed !== null) {
			target += prescribed;
			targetCount++;
		}
	}
	const seconds = Math.max(0, to - from);
	return {
		seconds,
		avgPower: mean(power, powerCount),
		maxPower: max,
		avgHr: mean(hr, hrCount),
		avgCadence: mean(cadence, cadenceCount),
		avgTarget: mean(target, targetCount),
		powerCoverage: seconds ? powerCount / seconds : 0
	};
}

/**
 * Per-lap measured stats for a ride that followed a workout. `steps` and `targets` align
 * with the samples; a lap without recorded seconds is null, not a lap of zeros.
 */
export function lapStats(
	samples: readonly Observation[],
	steps: readonly (number | null)[],
	targets: readonly (number | null)[] | undefined,
	lapSteps: readonly number[]
): (LapStats | null)[] {
	const runs = stepRuns(steps.slice(0, samples.length));
	return matchLaps(lapSteps, runs).map((run) =>
		run ? rangeStats(samples, targets, run.from, run.to) : null
	);
}
