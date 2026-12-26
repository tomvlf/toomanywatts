// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the time at each level of power into words, and compares the heart rate of both halves.
 */

import { formatClock } from '$lib/shared-kernel/units';
import type { DistributionBin } from '../../application/queries/activity-streams';

/** Heart rate is compared across the halves only over at least this many matched seconds. */
export const MIN_MATCHED_SECONDS = 300;

/** "200-225 W" */
export const binLabel = (bin: Pick<DistributionBin, 'from' | 'to'>) => `${bin.from}-${bin.to} W`;

/** The bins from the first with any time to the last; empty bins between them stay. */
export function visibleBins(bins: readonly DistributionBin[]): DistributionBin[] {
	const first = bins.findIndex((bin) => bin.seconds > 0);
	if (first < 0) return [];
	let last = bins.length - 1;
	while (last > first && bins[last].seconds === 0) last--;
	return bins.slice(first, last + 1);
}

/** The histogram's takeaway: where the most time went. */
export function distributionTakeaway(bins: readonly DistributionBin[]): string {
	const total = bins.reduce((sum, bin) => sum + bin.seconds, 0);
	if (!total) return 'No power was recorded.';
	const most = bins.reduce((best, bin) => (bin.seconds > best.seconds ? bin : best));
	return `Most time at ${binLabel(most)}: ${formatClock(most.seconds)} of ${formatClock(total)} with power.`;
}

/**
 * How much higher heart rate ran in the second half at the same power, in bpm: the mean of
 * each bin's difference, weighted by the seconds both halves have there. Coasting (the
 * lowest bin) is left out. Null below MIN_MATCHED_SECONDS matched seconds.
 */
export function heartRateDrift(bins: readonly DistributionBin[]): number | null {
	let weight = 0;
	let sum = 0;
	for (const bin of bins) {
		if (bin.from === 0 || bin.hrEarly === null || bin.hrLate === null) continue;
		const w = Math.min(bin.earlySeconds, bin.lateSeconds);
		weight += w;
		sum += w * (bin.hrLate - bin.hrEarly);
	}
	return weight >= MIN_MATCHED_SECONDS ? sum / weight : null;
}

/** Plain statement of the drift, or why there is none; never a verdict about health. */
export function driftTakeaway(bins: readonly DistributionBin[]): string {
	const drift = heartRateDrift(bins);
	if (drift === null)
		return 'Too little time at the same power in both halves to compare heart rate.';
	const bpm = Math.round(Math.abs(drift));
	if (bpm === 0) return 'At the same power, heart rate was the same in both halves.';
	return `At the same power, heart rate averaged ${bpm} bpm ${drift > 0 ? 'higher' : 'lower'} in the second half than in the first.`;
}
