// SPDX-License-Identifier: Apache-2.0
/**
 * @file Scores how heavy an activity was: 100 points is about one hour as hard as possible. Power is the
 * best measure, then pace, then heart rate.
 */

import {
	heartRateStress,
	intensityStress,
	powerStress,
	reserveFits
} from '$lib/shared-kernel/load-math';
import type { LoadStrategy, SportDescriptor } from '$lib/shared-kernel/sports';
import { lengthSeconds } from '$lib/shared-kernel/swim';
import type { Observation, Performance, PerformanceInput } from '../model';

/** A measured score of zero is valid. Only null asks the dispatcher to try another method. */
export type LoadAdapter = (input: PerformanceInput) => number | null;
/** The score, how it was measured, or why there is none. */
type Load = Pick<Performance, 'tss' | 'loadMethod' | 'loadReason'>;

/** Estimate level-equivalent running speed. Grade is a ratio, not a percentage. */
// Minetti et al. (2002), doi:10.1152/japplphysiol.01177.2001: running cost relative to level.
export function adjustedSpeed({ speedMps, grade: g }: Observation) {
	if (speedMps === null || g === null || Math.abs(g) > 0.45) return null;
	const cost = 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;
	// Here 3.6 is the polynomial's level-ground cost, not a km/h conversion.
	return (speedMps * cost) / 3.6;
}

/** Integrate squared intensity relative to an explicit threshold in the same units as read(). */
const stress = (
	samples: readonly Observation[],
	read: (sample: Observation) => number | null,
	threshold: number
) => intensityStress(samples.map(read), threshold);

/** Score swimming from speed relative to CSS, with intensity cubed and rest excluded by the caller. */
export function swimDistanceStress(
	distanceM: number,
	seconds: number,
	thresholdSpeed: number
): number | null {
	if (
		![distanceM, seconds, thresholdSpeed].every(Number.isFinite) ||
		distanceM <= 0 ||
		seconds <= 0 ||
		thresholdSpeed <= 0
	)
		return null;
	return ((distanceM / seconds / thresholdSpeed) ** 3 * seconds) / 36;
}

/** Score a swim length by length; a swim with unmeasured lengths, or only rest, has no score. */
const swimStress = (input: PerformanceInput, thresholdSpeed: number): number | null => {
	const swum = (input.swim?.lengths ?? []).filter((length) => !length.rest);
	if (input.swim?.lengths.length) {
		let total = 0;
		for (const length of swum) {
			const seconds = lengthSeconds(length);
			if (seconds === null || length.metres === null) return null;
			const score = swimDistanceStress(length.metres, seconds, thresholdSpeed);
			if (score === null) return null;
			total += score;
		}
		return swum.length ? total : null;
	}
	const measured = input.samples.filter((sample) => sample.speedMps !== null);
	if (!measured.length || measured.length < input.samples.length * 0.8) return null;
	return measured.reduce((total, sample) => {
		const speed = sample.speedMps ?? 0;
		return speed > 0 ? total + (speed / thresholdSpeed) ** 3 / 36 : total;
	}, 0);
};

// Keep calibration conversions here so no adapter needs to know a sport ID.
const adapters: Partial<Record<LoadStrategy, LoadAdapter>> = {
	/** Apply the normalized effort ratio to the duration of the sampled activity. */
	powerTSS: ({ samples, thresholds }) =>
		thresholds.ftp
			? powerStress(
					samples.map(({ at, power }) => ({ at, value: power })),
					thresholds.ftp
				)
			: null,
	/** Convert threshold seconds/km to m/s before comparing against graded speed. */
	rTSS: ({ samples, thresholds }) =>
		thresholds.paceSeconds ? stress(samples, adjustedSpeed, 1000 / thresholds.paceSeconds) : null,
	sTSS: (input) =>
		input.thresholds.paceSeconds ? swimStress(input, 1000 / input.thresholds.paceSeconds) : null,
	/**
	 * Heart rate reserve when resting and maximum heart rate are known, because heart rate
	 * starts well above zero and squaring it overrates easy work; otherwise the squared ratio.
	 */
	hrTSS: ({ samples, thresholds, heartRange }) =>
		!thresholds.hr
			? null
			: heartRange && reserveFits(thresholds.hr, heartRange)
				? heartRateStress(
						samples.map((s) => s.hr),
						thresholds.hr,
						heartRange
					)
				: stress(samples, (s) => s.hr, thresholds.hr)
};
/** The order in which the ways of measuring are tried. */
const order: readonly LoadStrategy[] = ['powerTSS', 'rTSS', 'sTSS', 'hrTSS'];

/**
 * Start at the descriptor's preferred method and skip incompatible fallbacks. Preserve the
 * actual method for downstream comparisons: equal scores need not have comparable sources.
 */
export function load(sport: SportDescriptor, input: PerformanceInput): Load {
	const chain = order.includes(sport.load) ? order.slice(order.indexOf(sport.load)) : [sport.load];
	for (const method of chain) {
		if (method === 'rTSS' && (sport.unit !== 'pace' || sport.id === 'swim')) continue;
		if (method === 'sTSS' && sport.id !== 'swim') continue;
		if (method === 'hrTSS' && !sport.outdoorSensors.includes('hr')) continue;
		const tss = adapters[method]?.(input);
		if (tss != null) return { tss, loadMethod: method };
	}
	return {
		tss: null,
		loadMethod: 'none',
		loadReason: 'No eligible load method with sufficient measurements and threshold.'
	};
}
