// SPDX-License-Identifier: Apache-2.0
import { utcMidnight } from './thresholds';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Effort, HrPowerPoint, HrSpeedPoint, Observation } from './model';

/**
 * Threshold heart rate estimated from saved activities, for the athlete to review before
 * anything is saved. Two sources:
 *
 * - Heart rate at FTP (watts sports with an FTP): a least-squares line of heart rate on
 *   power through the steady 5-minute stretches of the last 90 days, read at the FTP in
 *   effect. Below threshold heart rate rises roughly linearly with power, so ordinary
 *   rides with some tempo work are enough; no all-out effort is needed.
 * - Heart rate at threshold pace (pace sports with a threshold pace): the same line on
 *   hill-adjusted speed (the Minetti grade cost rTSS uses), read at threshold speed.
 *   Seconds without grade are skipped, never taken as level.
 * - Best 20 minutes: 95% of the highest 20-minute mean heart rate of the last 90 days.
 *   Derived from Joe Friel's test, which averages the last 20 minutes of a 30-minute solo
 *   all-out effort with no factor; the 0.95 keeps this a few beats lower, the safe side. It
 *   is only right when one of those activities was a real all-out effort; otherwise it
 *   reads low.
 *
 * Every number below has its source and label in docs/coach-evidence.md.
 *
 * Values are rounded down to a whole bpm: a threshold that is too high would understate
 * hrTSS, which is the unsafe direction for load limits.
 */
export const HR_ESTIMATE_SPAN_DAYS = 90;
/** Plausible threshold heart rate in bpm. */
export const HR_RANGE = { min: 100, max: 210 } as const;
/** A reading outside this range is a sensor error, never a heart rate. */
export const HR_READING_RANGE = { min: 30, max: 240 } as const;
/** A cautious factor on the best 20-minute mean; Friel's own test applies none. */
export const TWENTY_MINUTE_HR_FACTOR = 0.95;
/** The best-effort duration the fallback rests on. */
export const BEST_HR_SECONDS = 1200;

/** Length of one steady stretch, and the lead-in skipped because heart rate lags power. */
export const STEADY_SECONDS = 300;
/** Heart rate needs this long to settle after a change of effort; skipped at a stretch's start. */
export const HR_LAG_SECONDS = 120;
/** Each 30-second mean must stay within this share of the stretch's mean power. */
export const STEADY_TOLERANCE = 0.15;
/** GPS speed is noisier than power, so a run's stretch may vary a little more. */
export const STEADY_SPEED_TOLERANCE = 0.2;
/** Stretches below this power are coasting or soft-pedalling, not a steady effort. */
export const MIN_STEADY_WATTS = 50;
/** Stretches slower than 12:00/km (the slowest plausible threshold pace) are walking. */
export const MIN_STEADY_MPS = 1000 / 720;
/** Stretches the fit needs at least. */
export const MIN_POINTS = 8;
/** The stretches must span at least this share of the threshold. */
export const MIN_POWER_SPAN = 0.2;
/** Some stretch must reach this share of the threshold, so the line is read near its data. */
export const MIN_TOP_SHARE = 0.75;
/** Below this r² heart rate does not follow power closely enough to read a threshold. */
export const MIN_R2 = 0.3;
/** One recording contributes at most this many stretches. */
export const MAX_POINTS_PER_RECORDING = 48;

/** One day in milliseconds. */
const dayMs = 86_400_000;

/** A heart rate that can be real; null otherwise. */
const reading = (hr: number | null) =>
	hr !== null && hr >= HR_READING_RANGE.min && hr <= HR_READING_RANGE.max ? hr : null;

/** One plausible heart rate reading per observation; anything else is null. */
export const hrReadings = (samples: readonly Observation[]) => samples.map((s) => reading(s.hr));

/** One steady stretch of any intensity: its mean and the mean heart rate after the lag. */
type Stretch = { value: number; hr: number };

/**
 * Disjoint steady 5-minute stretches with an intensity reading and heart rate in every
 * second: the mean intensity of the whole stretch against the mean heart rate of its last
 * 3 minutes, after heart rate has caught up. Each 30-second mean must stay within
 * `tolerance` of the stretch's mean. A stretch that fails restarts on the next second.
 */
function steadyStretches(
	samples: readonly Observation[],
	read: (sample: Observation) => number | null,
	tolerance: number,
	minimum: number
): Stretch[] {
	const points: Stretch[] = [];
	const hr = hrReadings(samples);
	const values = samples.map(read);
	let start = 0;
	for (let i = 0; i < samples.length; i++) {
		const missing = values[i] === null || hr[i] === null;
		if (missing || (i > start && samples[i].at - samples[i - 1].at !== 1000)) {
			start = missing ? i + 1 : i;
			continue;
		}
		if (i - start + 1 < STEADY_SECONDS) continue;
		let total = 0;
		for (let j = start; j <= i; j++) total += values[j]!;
		const mean = total / STEADY_SECONDS;
		let steady = mean >= minimum;
		for (let chunk = start; steady && chunk <= i; chunk += 30) {
			let sum = 0;
			for (let j = chunk; j < chunk + 30; j++) sum += values[j]!;
			if (Math.abs(sum / 30 - mean) > mean * tolerance) steady = false;
		}
		if (!steady) {
			start++;
			continue;
		}
		let beats = 0;
		for (let j = start + HR_LAG_SECONDS; j <= i; j++) beats += hr[j]!;
		points.push({
			value: mean,
			hr: Math.round((beats / (STEADY_SECONDS - HR_LAG_SECONDS)) * 10) / 10
		});
		if (points.length >= MAX_POINTS_PER_RECORDING) break;
		start = i + 1;
	}
	return points;
}

/** Steady 5-minute power stretches (within 15%, at least 50 W) against heart rate. */
export const steadyHrPower = (samples: readonly Observation[]): HrPowerPoint[] =>
	steadyStretches(samples, (s) => s.power, STEADY_TOLERANCE, MIN_STEADY_WATTS).map((p) => ({
		watts: Math.round(p.value * 10) / 10,
		hr: p.hr
	}));

/**
 * Steady 5-minute hill-adjusted speed stretches (within 20%, faster than 12:00/km)
 * against heart rate. `adjusted` is the grade-cost speed rTSS uses; null without grade.
 */
export const steadyHrSpeed = (
	samples: readonly Observation[],
	adjusted: (sample: Observation) => number | null
): HrSpeedPoint[] =>
	steadyStretches(samples, adjusted, STEADY_SPEED_TOLERANCE, MIN_STEADY_MPS).map((p) => ({
		mps: Math.round(p.value * 100) / 100,
		hr: p.hr
	}));

/** One dated activity and what its analysis stored about heart rate. */
export type HrHistory = Readonly<{
	/** The unique name of the activity. */
	recordingId: ID;
	/** When it was, in Unix milliseconds. */
	at: number;
	/** The best average heart rate for several durations. */
	hrCurve?: readonly Effort[];
	/** Steady stretches with power and heart rate. */
	hrPower?: readonly HrPowerPoint[];
	/** Steady stretches with speed and heart rate. */
	hrSpeed?: readonly HrSpeedPoint[];
}>;

/** A threshold heart rate suggestion, where it came from and from which date it would apply. */
export type HrEstimate = Readonly<{
	/** Which of the three ways gave the estimate. */
	source: 'hr-at-ftp' | 'hr-at-threshold-pace' | 'best-20-minutes';
	/** Whole bpm. */
	hr: number;
	/** UTC midnight from which the estimate would apply: its oldest basis activity. */
	effectiveFrom: number;
	/** The activities it rests on. */
	recordingIds: readonly ID[];
	/** Heart rate at FTP only: the FTP it was read at. */
	ftp: number | null;
	/** Heart rate at threshold pace only: the pace in s/km it was read at. */
	paceSeconds: number | null;
	/** Both line fits: steady stretches used and fit quality. */
	points: number | null;
	/** How well the line fits: 1 is perfect, 0 is not at all. */
	r2: number | null;
	/** Best 20 minutes only: the mean heart rate of that effort. */
	bestHr: number | null;
}>;

/** Only the activities of the last 90 days. */
const recent = (items: readonly HrHistory[], now: number) => {
	const from = now - HR_ESTIMATE_SPAN_DAYS * dayMs;
	return items.filter((item) => Number.isFinite(item.at) && item.at >= from && item.at <= now);
};

/** A line through the stretches, and the heart rate it gives. */
type Fit = Readonly<{ hr: number; points: number; r2: number; used: readonly HrHistory[] }>;

/**
 * Least-squares line of heart rate on intensity: its slope, r² and the heart rate it puts at
 * any intensity. Needs at least two distinct intensities; otherwise the slope is NaN.
 */
export function fitLine(points: readonly Readonly<{ value: number; hr: number }>[]) {
	const n = points.length;
	const meanX = points.reduce((sum, p) => sum + p.value, 0) / n;
	const meanH = points.reduce((sum, p) => sum + p.hr, 0) / n;
	let sxy = 0,
		sxx = 0,
		syy = 0;
	for (const p of points) {
		sxy += (p.value - meanX) * (p.hr - meanH);
		sxx += (p.value - meanX) ** 2;
		syy += (p.hr - meanH) ** 2;
	}
	const slope = sxy / sxx;
	const r2 = syy > 0 && sxx > 0 ? (sxy * sxy) / (sxx * syy) : 0;
	return { slope, r2, at: (value: number) => meanH + slope * (value - meanX) };
}

/**
 * Heart rate at `threshold` on a least-squares line of heart rate on intensity through
 * the steady stretches of the last 90 days. `words` name the estimate in its reasons.
 */
function fitAt(
	items: readonly HrHistory[],
	stretches: (item: HrHistory) => readonly Stretch[],
	threshold: number,
	now: number,
	/** Words for the messages. */
	words: Readonly<{ what: string; tooEasy: (top: number) => string }>
): Result<Fit> {
	const used = recent(items, now).filter((item) => stretches(item).length);
	const points = used.flatMap(stretches);
	if (points.length < MIN_POINTS)
		return err(
			`${words.what[0].toUpperCase()}${words.what.slice(1)} needs ${MIN_POINTS} steady 5-minute stretches with heart rate in the last ${HR_ESTIMATE_SPAN_DAYS} days; found ${points.length}.`
		);
	const values = points.map((p) => p.value);
	const top = Math.max(...values);
	if (top < threshold * MIN_TOP_SHARE)
		return err(`${words.tooEasy(top)} Add a few steady tempo or threshold blocks.`);
	if (top - Math.min(...values) < threshold * MIN_POWER_SPAN)
		return err(
			`Your steady stretches are all at about the same effort, so ${words.what} cannot be read from them.`
		);
	const n = points.length;
	const { slope, r2, at } = fitLine(points);
	if (!(slope > 0) || r2 < MIN_R2)
		return err(
			`Heart rate does not follow your effort closely enough (r² ${r2.toFixed(2)}, at least ${MIN_R2} needed); a sensor problem or very different conditions are likely.`
		);
	const hr = Math.floor(at(threshold));
	if (hr < HR_RANGE.min || hr > HR_RANGE.max)
		return err(`The estimated ${hr} bpm is outside the plausible range.`);
	return ok({ hr, points: n, r2: Math.round(r2 * 100) / 100, used });
}

/** Turns a line into an estimate. */
const fitted = (
	fit: Fit,
	source: HrEstimate['source'],
	read: Pick<HrEstimate, 'ftp' | 'paceSeconds'>
): HrEstimate => ({
	source,
	hr: fit.hr,
	effectiveFrom: utcMidnight(Math.min(...fit.used.map((item) => item.at))),
	recordingIds: fit.used.map((item) => item.recordingId),
	...read,
	points: fit.points,
	r2: fit.r2,
	bestHr: null
});

/**
 * Threshold heart rate as the heart rate at `ftp` on a least-squares line through the
 * steady power stretches of the last 90 days. Returns the reason instead of a value when
 * there are too few stretches, they do not reach near FTP, or heart rate does not follow.
 */
export function estimateHrAtFtp(
	items: readonly HrHistory[],
	ftp: number,
	now: number
): Result<HrEstimate> {
	if (!Number.isFinite(ftp) || ftp <= 0) return err('Heart rate at FTP needs an FTP.');
	const fit = fitAt(
		items,
		(item) => (item.hrPower ?? []).map((p) => ({ value: p.watts, hr: p.hr })),
		ftp,
		now,
		{
			what: 'heart rate at FTP',
			tooEasy: (top) =>
				`Your steadiest stretches reach ${Math.round(top)} W, under ${Math.round(MIN_TOP_SHARE * 100)}% of your ${ftp} W FTP.`
		}
	);
	return fit.ok ? ok(fitted(fit.value, 'hr-at-ftp', { ftp, paceSeconds: null })) : fit;
}

/** A speed as a pace, such as "4:30/km". */
const pace = (mps: number) => {
	const seconds = Math.round(1000 / mps);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}/km`;
};

/**
 * Threshold heart rate as the heart rate at threshold speed on a least-squares line
 * through the steady hill-adjusted speed stretches of the last 90 days, with the same
 * requirements as heart rate at FTP.
 */
export function estimateHrAtPace(
	items: readonly HrHistory[],
	paceSeconds: number,
	now: number
): Result<HrEstimate> {
	if (!Number.isFinite(paceSeconds) || paceSeconds <= 0)
		return err('Heart rate at threshold pace needs a threshold pace.');
	const speed = 1000 / paceSeconds;
	const fit = fitAt(
		items,
		(item) => (item.hrSpeed ?? []).map((p) => ({ value: p.mps, hr: p.hr })),
		speed,
		now,
		{
			what: 'heart rate at threshold pace',
			tooEasy: () =>
				`None of your steady stretches is faster than ${pace(speed * MIN_TOP_SHARE)} hill-adjusted, ${Math.round(MIN_TOP_SHARE * 100)}% of threshold speed.`
		}
	);
	return fit.ok ? ok(fitted(fit.value, 'hr-at-threshold-pace', { ftp: null, paceSeconds })) : fit;
}

/** 95% of the best 20-minute mean heart rate of the last 90 days, dated on that activity. */
export function estimateFromBestHr(items: readonly HrHistory[], now: number): Result<HrEstimate> {
	let best: { item: HrHistory; hr: number } | null = null;
	for (const item of recent(items, now)) {
		const value = item.hrCurve?.find((effort) => effort.seconds === BEST_HR_SECONDS)?.value;
		if (typeof value === 'number' && Number.isFinite(value) && (!best || value > best.hr))
			best = { item, hr: value };
	}
	if (!best)
		return err(`No 20 continuous minutes of heart rate in the last ${HR_ESTIMATE_SPAN_DAYS} days.`);
	const hr = Math.floor(best.hr * TWENTY_MINUTE_HR_FACTOR);
	if (hr < HR_RANGE.min || hr > HR_RANGE.max)
		return err(`95% of your best 20 minutes, ${hr} bpm, is outside the plausible range.`);
	return ok({
		source: 'best-20-minutes',
		hr,
		effectiveFrom: utcMidnight(best.item.at),
		recordingIds: [best.item.recordingId],
		ftp: null,
		paceSeconds: null,
		points: null,
		r2: null,
		bestHr: Math.round(best.hr)
	});
}
