// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the numbers of one activity: load, best efforts, zones and how the heart kept up.
 */

import { defaultSport, getSport, type SportId } from '$lib/shared-kernel/sports';
import { swimDistanceEfforts } from '$lib/shared-kernel/swim';
import { everySecond, normalizedPower, type TimedValue } from '$lib/shared-kernel/load-math';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	MeasuredHighZone,
	Observation,
	Performance,
	PerformanceInput,
	ZoneMinutes
} from '../model';
import { adjustedSpeed, load } from './load';
import { sampleSummary, swimSummary } from '../activity-summary';
import { PEAK_HR_SECONDS } from '../heart-range';
import { hrReadings, steadyHrPower, steadyHrSpeed } from '../hr-estimate';

/**
 * Produce rolling intensity means for a duration in seconds. Both arrays share indices:
 * the observations establish continuity and the values supply the sport's primary series.
 */
function windows(samples: readonly Observation[], values: (number | null)[], size: number) {
	const averages: number[] = [];
	let sum = 0,
		span = 0;
	for (let i = 0; i < values.length; i++) {
		const value = values[i];
		// Drop the running sum on a dropout. A valid post-gap sample starts a new span.
		if (value === null || (i && samples[i].at - samples[i - 1].at !== 1000)) {
			span = 0;
			sum = 0;
		}
		if (value === null) continue;
		sum += value;
		if (++span > size) sum -= Number(values[i - size]);
		if (span >= size) averages.push(sum / size);
	}
	return averages;
}

/** The distances, in metres, whose best times count in a sport; other sports have a list of their own. */
const BEST_DISTANCES: Readonly<Partial<Record<SportId, readonly number[]>>> = {
	swim: [100, 200, 400, 800, 1500],
	row: [500, 1000, 2000, 5000, 6000, 21097]
};

/**
 * Find the shortest uninterrupted, whole-second split covering a target distance.
 * Speed in m/s contributes that many metres per observation. An unreached distance
 * contributes no row to the activity's distance efforts.
 */
function fastest(samples: readonly Observation[], metres: number) {
	let distance = 0,
		start = 0,
		best = Infinity;
	for (let i = 0; i < samples.length; i++) {
		const { speedMps, at } = samples[i];
		if (speedMps === null || (i && at - samples[i - 1].at !== 1000)) {
			start = i;
			distance = 0;
		}
		if (speedMps === null) {
			start++;
			continue;
		}
		distance += speedMps;
		// Shrink from the left until removing another second would lose the target.
		while (distance >= metres) {
			best = Math.min(best, i - start + 1);
			distance -= Number(samples[start++].speedMps);
		}
	}
	return Number.isFinite(best) ? [{ metres, seconds: best }] : [];
}

/** The mean over the seconds that have a value. */
const mean = (values: readonly TimedValue[]) => {
	const known = values.flatMap(({ value }) => (value === null ? [] : [value]));
	return known.reduce((sum, value) => sum + value, 0) / known.length;
};

/**
 * Estimate Pa:HR or Pw:HR as the percentage drop in output per heartbeat. Compare equal
 * halves (skip an odd centre sample) over the seconds that have both values, and require
 * them in at least 80% of each half, like the load scores. `output` sums up one half: as
 * TrainingPeaks does, normalized power for a ride and hill-adjusted speed for a run.
 */
function drift(
	samples: readonly Observation[],
	values: (number | null)[],
	output: (half: readonly TimedValue[]) => number | null
) {
	const ratios: number[] = [];
	const half = Math.floor(samples.length / 2);
	if (!half) return null;
	for (const start of [0, samples.length - half]) {
		const measured: TimedValue[] = [];
		let heart = 0,
			paired = 0;
		for (let i = start; i < start + half; i++) {
			const value = values[i],
				{ at, hr } = samples[i];
			measured.push({ at, value });
			if (value === null || !hr) continue;
			heart += hr;
			paired++;
		}
		const effort = paired < half * 0.8 ? null : output(measured);
		if (effort === null) return null;
		ratios.push(effort / (heart / paired));
	}
	return ratios[0] ? 100 * (1 - ratios[1] / ratios[0]) : null;
}

/** Counts the seconds above 105% of the threshold, and notes the first and the last. */
function measuredHighZone(
	samples: readonly Observation[],
	read: (sample: Observation) => number | null,
	threshold: number
): MeasuredHighZone | undefined {
	let seconds = 0;
	let firstAt = 0;
	let lastAt = 0;
	for (const sample of samples) {
		const { at } = sample;
		const value = read(sample);
		if (value === null || value * 100 <= threshold * 105) continue;
		if (seconds && at - lastAt < 1000) continue;
		if (!seconds) firstAt = at;
		lastAt = at;
		seconds++;
	}
	return seconds ? { seconds, firstAt, lastAt } : undefined;
}

/** Bucket measured power seconds once each; duplicate timestamps inside a second add nothing. */
function zoneMinutes(samples: readonly Observation[], ftp: number): ZoneMinutes | undefined {
	let total = 0;
	let z1z2 = 0;
	let z4plus = 0;
	let z5plus = 0;
	let lastAt = -Infinity;
	for (const { at, power } of samples) {
		if (power === null || at - lastAt < 1000) continue;
		lastAt = at;
		total++;
		if (power * 100 <= ftp * 75) z1z2++;
		if (power * 100 > ftp * 90) z4plus++;
		if (power * 100 > ftp * 105) z5plus++;
	}
	return total
		? { total: total / 60, z1z2: z1z2 / 60, z4plus: z4plus / 60, z5plus: z5plus / 60 }
		: undefined;
}

/**
 * Worker entry into performance analysis. Validate once, then project only the metrics
 * enabled by the descriptor. Missing measurements are valid input, unlike corrupt values
 * or reordered timestamps, which would invalidate the sliding windows.
 */
export function computePerformance(input: PerformanceInput): Result<Performance> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	const sport = found.value;
	const { thresholds } = input;
	if (Object.values(thresholds).some((v) => !Number.isFinite(v) || v <= 0))
		return err('Thresholds must be positive numbers.');
	if (
		input.samples.some(
			(s, i) =>
				!Number.isFinite(s.at) ||
				(i && s.at <= input.samples[i - 1].at) ||
				[s.power, s.speedMps, s.hr, s.cadence].some(
					(v) => v !== null && (!Number.isFinite(v) || v < 0)
				) ||
				(s.grade !== null && !Number.isFinite(s.grade))
		)
	)
		return err('Invalid sample or time order.');
	// Every rule below counts seconds, whatever spacing the file was recorded with.
	const samples = everySecond(input.samples);
	/** Gate output by capability, not by whether this particular session supplied enough samples. */
	const has = (metric: (typeof sport.metrics)[number]) => sport.metrics.includes(metric);
	const performance: Performance = has('load')
		? load(sport, { ...input, samples })
		: { tss: null, loadMethod: 'none' };
	const pace = sport.unit === 'pace';
	if (!pace && thresholds.ftp !== undefined) {
		const highZone = measuredHighZone(samples, (s) => s.power, thresholds.ftp);
		if (highZone) performance.measuredHighZone = highZone;
		// The seven power levels were set for cycling; another watts sport has no such table.
		const zones = sport.id === defaultSport ? zoneMinutes(samples, thresholds.ftp) : null;
		if (zones) performance.zoneMinutes = zones;
	}
	const speed = sport.id === 'swim' ? (sample: Observation) => sample.speedMps : adjustedSpeed;
	// Runs: seconds faster than 105% of threshold speed, hill-adjusted like rTSS. Without
	// grade a second is unmeasured, never assumed level.
	if (pace && sport.id !== 'swim' && thresholds.paceSeconds !== undefined) {
		const highZone = measuredHighZone(samples, speed, 1000 / thresholds.paceSeconds);
		if (highZone) performance.measuredHighZone = highZone;
	}
	// Average speed before converting to seconds/km. Averaging reciprocal paces would
	// over-weight slow seconds and make a measured standstill impossible to represent.
	const values = samples.map((s) => (pace ? s.speedMps : s.power));
	const durations = [
		1,
		5,
		15,
		30,
		60,
		120,
		300,
		...(sport.id === defaultSport ? [480] : []),
		600,
		1200,
		1800,
		3600
	];
	const curve = durations.flatMap((seconds) => {
		if (seconds > samples.length) return [];
		const best = windows(samples, values, seconds).reduce((a, b) => Math.max(a, b), -Infinity);
		return best < 0 || (pace && !best) ? [] : [{ seconds, value: pace ? 1000 / best : best }];
	});
	if (has('powerCurve')) performance.powerCurve = curve;
	if (has('paceCurve')) performance.paceCurve = curve;
	if (has('bestEfforts')) {
		performance.bestEfforts = curve;
		if (sport.outdoorSensors.includes('gps')) {
			const distances = BEST_DISTANCES[sport.id] ?? [100, 400, 1000, 5000, 10000];
			performance.distanceEfforts = input.swim?.lengths.length
				? swimDistanceEfforts(input.swim, distances)
				: distances.flatMap((m) => fastest(samples, m));
		}
	}
	if (has('decoupling'))
		performance.decoupling = pace
			? (drift(samples, samples.map(speed), mean) ?? drift(samples, values, mean))
			: drift(samples, values, normalizedPower);
	if (has('eddington')) {
		// Eddington uses disjoint, complete minutes, not the overlapping curve windows.
		// Ranking descending gives the largest N with N minutes at >= N watts or km/h.
		const minutes: number[] = [];
		for (let i = 0; i + 60 <= samples.length; i += 60) {
			const [avg] = windows(samples.slice(i, i + 60), values.slice(i, i + 60), 60);
			if (avg !== undefined) minutes.push(avg * (pace ? 3.6 : 1));
		}
		performance.eddington = minutes.length
			? minutes.sort((a, b) => b - a).filter((v, i) => v >= i + 1).length
			: null;
	}
	// Heart rate for threshold HR estimates, from plausible readings only.
	if (sport.outdoorSensors.includes('hr')) {
		const hr = hrReadings(samples);
		const hrCurve = [600, 1200, 1800, 3600].flatMap((seconds) => {
			if (seconds > samples.length) return [];
			const best = windows(samples, hr, seconds).reduce((a, b) => Math.max(a, b), -Infinity);
			return best > 0 ? [{ seconds, value: Math.round(best * 10) / 10 }] : [];
		});
		if (hrCurve.length) performance.hrCurve = hrCurve;
		const peak = windows(samples, hr, PEAK_HR_SECONDS).reduce((a, b) => Math.max(a, b), 0);
		if (peak > 0) performance.peakHr = Math.round(peak);
		if (sport.unit === 'watts') {
			const hrPower = steadyHrPower(samples);
			if (hrPower.length) performance.hrPower = hrPower;
		}
		if (pace) {
			const hrSpeed = steadyHrSpeed(samples, speed);
			if (hrSpeed.length) performance.hrSpeed = hrSpeed;
		}
	}
	performance.summary =
		sport.id === 'swim'
			? swimSummary(samples, input.swim, sport.autoPauseSpeed)
			: sport.level
				? { ...sampleSummary(samples), elevationGainM: null }
				: sampleSummary(samples);
	return ok(performance);
}
