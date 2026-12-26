// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the chart of an activity small enough to draw quickly.
 */

import { normalizedPower } from '$lib/shared-kernel/load-math';
import type { Observation } from '../model';
import { rangeStats, stepRuns, type LapStats } from './laps';

/** The measured channels a timeline can draw, plus the workout's prescription. */
export type TimelineChannel =
	| 'power'
	| 'target'
	| 'hr'
	| 'cadence'
	| 'speed'
	| 'grade'
	/** From the GPS track, joined on the page; the samples carry none. */
	| 'elevation';

/**
 * One activity on its session clock, averaged into at most `budget` buckets so the page draws
 * a capped series whatever the ride's length. A bucket without a reading is null: pauses and
 * sensor dropouts show as gaps, never as zero.
 */
export type Timeline = Readonly<{
	/** Bucket starts, seconds since the first sample. */
	x: readonly number[];
	/** The first sample's timestamp (ms), to join other streams such as the GPS track. */
	startAt: number;
	/** How many seconds one point of the chart stands for. */
	bucketSeconds: number;
	/** Seconds from the first to the end of the last sample. */
	duration: number;
	/** W, W, bpm, rpm, km/h and % grade. */
	series: Readonly<Record<TimelineChannel, readonly (number | null)[]>>;
	/** Channels with at least one reading, in drawing order. */
	channels: readonly TimelineChannel[];
	/** Contiguous workout steps on the session clock, for shading. */
	laps: readonly Readonly<{ step: number; from: number; to: number }>[];
}>;

/** The order in which the lines are drawn. */
const ORDER: readonly TimelineChannel[] = [
	'power',
	'target',
	'hr',
	'cadence',
	'speed',
	'grade',
	'elevation'
];

/** Makes one value for each line of the chart. */
const perChannel = <T>(make: (channel: TimelineChannel) => T) =>
	Object.fromEntries(ORDER.map((channel) => [channel, make(channel)])) as Record<
		TimelineChannel,
		T
	>;

/** The default cap: about one bucket per horizontal pixel of a phone-width chart. */
export const TIMELINE_BUDGET = 600;

/**
 * Build the Timeline for an activity: its samples, and the workout targets and steps when
 * it followed one, averaged into at most `budget` buckets.
 */
export function timeline(
	samples: readonly Observation[],
	targets?: readonly (number | null)[],
	steps?: readonly (number | null)[],
	budget = TIMELINE_BUDGET
): Timeline {
	if (!samples.length) {
		const series = perChannel((): (number | null)[] => []);
		return { x: [], startAt: 0, bucketSeconds: 1, duration: 0, series, channels: [], laps: [] };
	}
	const start = samples[0].at;
	/** Seconds from the start to sample number `i`. */
	const elapsed = (i: number) => (samples[i].at - start) / 1000;
	const duration = elapsed(samples.length - 1) + 1;
	const bucketSeconds = Math.max(1, Math.ceil(duration / Math.max(1, budget)));
	const count = Math.ceil(duration / bucketSeconds);
	const sums = perChannel(() => new Float64Array(count));
	const counts = perChannel(() => new Uint32Array(count));
	/** Counts a value in its part of the chart; a missing value is not counted as zero. */
	const add = (channel: TimelineChannel, bucket: number, value: number | null | undefined) => {
		if (value === null || value === undefined || !Number.isFinite(value)) return;
		sums[channel][bucket] += value;
		counts[channel][bucket]++;
	};
	for (let i = 0; i < samples.length; i++) {
		const bucket = Math.min(count - 1, Math.floor(elapsed(i) / bucketSeconds));
		const sample = samples[i];
		add('power', bucket, sample.power);
		add('target', bucket, targets?.[i]);
		add('hr', bucket, sample.hr);
		add('cadence', bucket, sample.cadence);
		add('speed', bucket, sample.speedMps === null ? null : sample.speedMps * 3.6);
		add('grade', bucket, sample.grade === null ? null : sample.grade * 100);
	}
	const series = perChannel((c) =>
		Array.from(sums[c], (sum, i): number | null => (counts[c][i] ? sum / counts[c][i] : null))
	);
	const laps = steps
		? stepRuns(steps.slice(0, samples.length)).map((run) => ({
				step: run.step,
				from: elapsed(run.from),
				to: elapsed(run.to - 1) + 1
			}))
		: [];
	return {
		x: Array.from({ length: count }, (_, i) => i * bucketSeconds),
		startAt: start,
		bucketSeconds,
		duration,
		series,
		channels: ORDER.filter((c) => counts[c].some((n) => n > 0)),
		laps
	};
}

/** Candidate split lengths; the shortest giving at most `MAX_SPLITS` rows is used. */
const SPLIT_LENGTHS = [60, 300, 600, 900, 1800, 3600];
/** The most rows the fixed-length splits table shows. */
export const MAX_SPLITS = 40;

/** The shortest split length that gives at most MAX_SPLITS rows; an hour when none does. */
export const splitLength = (duration: number) =>
	SPLIT_LENGTHS.find((length) => Math.ceil(duration / length) <= MAX_SPLITS) ?? 3600;

/** One fixed-length window of the session clock with its measured averages. */
export type Split = Readonly<{ from: number; to: number; stats: LapStats }>;

/**
 * Fixed-length windows of the session clock, for activities without workout laps. A window
 * in which nothing was recorded (a long pause) is left out rather than listed as zeros.
 */
export function splits(
	samples: readonly Observation[],
	targets: readonly (number | null)[] | undefined,
	length: number
): Split[] {
	if (!samples.length) return [];
	const start = samples[0].at;
	const result: Split[] = [];
	let from = 0;
	while (from < samples.length) {
		const window = Math.floor((samples[from].at - start) / 1000 / length);
		let to = from;
		while (to < samples.length && Math.floor((samples[to].at - start) / 1000 / length) === window)
			to++;
		result.push({
			from: window * length,
			to: (window + 1) * length,
			stats: rangeStats(samples, targets, from, to)
		});
		from = to;
	}
	return result;
}

/** A span the athlete selected on the timeline, with its measured averages and NP. */
export type RangeSummary = Readonly<{
	/** Where the selection begins, in seconds. */
	from: number;
	/** Where it ends, in seconds. */
	to: number;
	/** Its averages. */
	stats: LapStats;
	/**
	 * The normalized power, in watts: an average in which hard moments count more. Null when unknown.
	 */
	normalizedPower: number | null;
	/** Mean measured speed, km/h; null when no speed was recorded in the span. */
	avgSpeed: number | null;
}>;

/** Summarize the samples from `from` up to `to` seconds after the first sample. */
export function rangeSummary(
	samples: readonly Observation[],
	targets: readonly (number | null)[] | undefined,
	from: number,
	to: number
): RangeSummary {
	const start = samples[0]?.at ?? 0;
	/** The first sample at or after a second. */
	const index = (seconds: number) => {
		// First sample at or after the given second: binary search, samples are time-ordered.
		let low = 0;
		let high = samples.length;
		const at = start + seconds * 1000;
		while (low < high) {
			const mid = (low + high) >> 1;
			if (samples[mid].at < at) low = mid + 1;
			else high = mid;
		}
		return low;
	};
	const first = index(Math.max(0, Math.min(from, to)));
	const last = index(Math.max(from, to));
	const slice = samples.slice(first, last);
	const speeds = slice.map((sample) => sample.speedMps).filter((value) => value !== null);
	return {
		from: Math.min(from, to),
		to: Math.max(from, to),
		stats: rangeStats(samples, targets, first, last),
		normalizedPower: normalizedPower(slice.map(({ at, power }) => ({ at, value: power }))),
		avgSpeed: speeds.length
			? (speeds.reduce((sum, value) => sum + value, 0) / speeds.length) * 3.6
			: null
	};
}
