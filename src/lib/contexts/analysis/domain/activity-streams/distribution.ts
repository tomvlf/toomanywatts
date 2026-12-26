// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows how long the athlete rode at each power, and how the heart answered.
 */

import type { Observation } from '../model';

/** One power bin: the seconds spent in it, and heart rate in each half of the activity. */
export type DistributionBin = Readonly<{
	/** Watts, inclusive. */
	from: number;
	/** Watts, exclusive. */
	to: number;
	/** Seconds spent at this power. */
	seconds: number;
	/** Mean heart rate over this bin's seconds in the first half; null without readings. */
	hrEarly: number | null;
	/** The same in the second half; null without readings. */
	hrLate: number | null;
	/** Seconds with heart rate behind each mean. */
	earlySeconds: number;
	/** The same for the second half. */
	lateSeconds: number;
}>;

/** A dot of the power against heart rate chart: the mean of `pointSeconds` paired seconds. */
export type PowerHrPoint = Readonly<{ power: number; hr: number; late: boolean }>;

/** Time in power bins and heart rate against power for one activity, ready to draw. */
export type Distribution = Readonly<{
	/** Bin width in watts. */
	width: number;
	/** From 0 W to the bin holding the highest reading; empty bins between stay at 0 s. */
	bins: DistributionBin[];
	/** At most `budget` dots, in time order; empty without heart rate. */
	points: PowerHrPoint[];
	/** How many seconds one dot stands for. */
	pointSeconds: number;
}>;

/** The histogram never has more bins than this; wider bins for very high peaks. */
export const MAX_BINS = 40;
/** The default histogram bin width in watts. */
export const BIN_WATTS = 25;
/** The most heart-rate-against-power dots drawn, so the chart stays cheap on a phone. */
export const SCATTER_BUDGET = 600;

/**
 * Time in power bins and heart rate against power, from the samples. Seconds count once
 * each, as in the measured summary. The halves split the session clock in two, so heart
 * rate at the same power can be compared early and late. Null without any power reading.
 */
export function distribution(
	samples: readonly Observation[],
	budget = SCATTER_BUDGET
): Distribution | null {
	const seconds: { at: number; power: number; hr: number | null }[] = [];
	let lastAt = -Infinity;
	for (const sample of samples) {
		if (sample.at - lastAt < 1000) continue;
		lastAt = sample.at;
		if (sample.power !== null && Number.isFinite(sample.power) && sample.power >= 0)
			seconds.push({
				at: sample.at,
				power: sample.power,
				hr: sample.hr !== null && Number.isFinite(sample.hr) ? sample.hr : null
			});
	}
	if (!seconds.length) return null;
	let peak = 0;
	for (const s of seconds) if (s.power > peak) peak = s.power;
	const width = BIN_WATTS * Math.max(1, Math.ceil((peak + 1) / (BIN_WATTS * MAX_BINS)));
	const count = Math.floor(peak / width) + 1;
	const mid = (samples[0].at + samples[samples.length - 1].at) / 2;
	const bins = Array.from({ length: count }, (_, i) => ({
		from: i * width,
		to: (i + 1) * width,
		seconds: 0,
		early: 0,
		earlySeconds: 0,
		late: 0,
		lateSeconds: 0
	}));
	const paired: { power: number; hr: number; at: number }[] = [];
	for (const s of seconds) {
		const bin = bins[Math.floor(s.power / width)];
		bin.seconds++;
		if (s.hr === null) continue;
		paired.push({ power: s.power, hr: s.hr, at: s.at });
		if (s.at < mid) {
			bin.early += s.hr;
			bin.earlySeconds++;
		} else {
			bin.late += s.hr;
			bin.lateSeconds++;
		}
	}
	const chunk = Math.max(1, Math.ceil(paired.length / budget));
	const points: PowerHrPoint[] = [];
	for (let i = 0; i < paired.length; i += chunk) {
		const group = paired.slice(i, i + chunk);
		/** The average of one value in this group of samples. */
		const sum = (pick: (p: (typeof group)[number]) => number) =>
			group.reduce((total, p) => total + pick(p), 0) / group.length;
		points.push({
			power: sum((p) => p.power),
			hr: sum((p) => p.hr),
			late: sum((p) => p.at) >= mid
		});
	}
	return {
		width,
		bins: bins.map(({ early, late, ...bin }) => ({
			...bin,
			hrEarly: bin.earlySeconds ? early / bin.earlySeconds : null,
			hrLate: bin.lateSeconds ? late / bin.lateSeconds : null
		})),
		points,
		pointSeconds: chunk
	};
}
