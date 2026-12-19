// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Effort, HrPowerPoint, Observation } from './model';

/**
 * Threshold heart rate estimated from saved activities, for the athlete to review before
 * anything is saved. Two sources:
 *
 * - Heart rate at FTP (watts sports with an FTP): a least-squares line of heart rate on
 *   power through the steady 5-minute stretches of the last 90 days, read at the FTP in
 *   effect. Below threshold heart rate rises roughly linearly with power, so ordinary
 *   rides with some tempo work are enough; no all-out effort is needed.
 * - Best 20 minutes: 95% of the highest 20-minute mean heart rate of the last 90 days,
 *   Joe Friel's 20-minute field test (The Cyclist's Training Bible). It is only right
 *   when one of those activities was a real all-out effort; otherwise it reads low.
 *
 * Values are rounded down to a whole bpm: a threshold that is too high would understate
 * hrTSS, which is the unsafe direction for load limits.
 */
export const HR_ESTIMATE_SPAN_DAYS = 90;
/** Plausible threshold heart rate in bpm. */
export const HR_RANGE = { min: 100, max: 210 } as const;
/** A reading outside this range is a sensor error, never a heart rate. */
export const HR_READING_RANGE = { min: 30, max: 240 } as const;
/** Friel: threshold heart rate is about 95% of a 20-minute all-out mean. */
export const TWENTY_MINUTE_HR_FACTOR = 0.95;
/** The best-effort duration the fallback rests on. */
export const BEST_HR_SECONDS = 1200;

/** Length of one steady stretch, and the lead-in skipped because heart rate lags power. */
export const STEADY_SECONDS = 300;
export const HR_LAG_SECONDS = 120;
/** Each 30-second mean must stay within this share of the stretch's mean power. */
export const STEADY_TOLERANCE = 0.15;
/** Stretches below this power are coasting or soft-pedalling, not a steady effort. */
export const MIN_STEADY_WATTS = 50;
/** The fit needs this many stretches, spanning this share of FTP, reaching this share of FTP. */
export const MIN_POINTS = 8;
export const MIN_POWER_SPAN = 0.2;
export const MIN_TOP_SHARE = 0.75;
/** Below this r² heart rate does not follow power closely enough to read a threshold. */
export const MIN_R2 = 0.3;
/** One recording contributes at most this many stretches. */
export const MAX_POINTS_PER_RECORDING = 48;

const dayMs = 86_400_000;

const reading = (hr: number | null) =>
	hr !== null && hr >= HR_READING_RANGE.min && hr <= HR_READING_RANGE.max ? hr : null;

/** One plausible heart rate reading per observation; anything else is null. */
export const hrReadings = (samples: readonly Observation[]) => samples.map((s) => reading(s.hr));

/**
 * Disjoint steady 5-minute stretches with both power and heart rate in every second:
 * the mean power of the whole stretch against the mean heart rate of its last 3 minutes,
 * after heart rate has caught up. Each 30-second mean must stay within 15% of the
 * stretch's mean power. A stretch that fails restarts the search on the next second.
 */
export function steadyHrPower(samples: readonly Observation[]): HrPowerPoint[] {
	const points: HrPowerPoint[] = [];
	const hr = hrReadings(samples);
	let start = 0;
	for (let i = 0; i < samples.length; i++) {
		const broken =
			samples[i].power === null ||
			hr[i] === null ||
			(i > start && samples[i].at - samples[i - 1].at !== 1000);
		if (broken) {
			start = samples[i].power === null || hr[i] === null ? i + 1 : i;
			continue;
		}
		if (i - start + 1 < STEADY_SECONDS) continue;
		const watts: number[] = [];
		let total = 0;
		for (let j = start; j <= i; j++) total += samples[j].power!;
		const mean = total / STEADY_SECONDS;
		let steady = mean >= MIN_STEADY_WATTS;
		for (let chunk = start; steady && chunk <= i; chunk += 30) {
			let sum = 0;
			for (let j = chunk; j < chunk + 30; j++) sum += samples[j].power!;
			watts.push(sum / 30);
			if (Math.abs(sum / 30 - mean) > mean * STEADY_TOLERANCE) steady = false;
		}
		if (!steady) {
			start++;
			continue;
		}
		let beats = 0;
		for (let j = start + HR_LAG_SECONDS; j <= i; j++) beats += hr[j]!;
		points.push({
			watts: Math.round(mean * 10) / 10,
			hr: Math.round((beats / (STEADY_SECONDS - HR_LAG_SECONDS)) * 10) / 10
		});
		if (points.length >= MAX_POINTS_PER_RECORDING) break;
		start = i + 1;
	}
	return points;
}

/** One dated activity and what its analysis stored about heart rate. */
export type HrHistory = Readonly<{
	recordingId: ID;
	at: number;
	hrCurve?: readonly Effort[];
	hrPower?: readonly HrPowerPoint[];
}>;

/** A threshold heart rate suggestion, where it came from and from which date it would apply. */
export type HrEstimate = Readonly<{
	source: 'hr-at-ftp' | 'best-20-minutes';
	/** Whole bpm. */
	hr: number;
	/** UTC midnight from which the estimate would apply: its oldest basis activity. */
	effectiveFrom: number;
	/** The activities it rests on. */
	recordingIds: readonly ID[];
	/** Hr at FTP only: the FTP read at, steady stretches used and fit quality. */
	ftp: number | null;
	points: number | null;
	r2: number | null;
	/** Best 20 minutes only: the mean heart rate of that effort. */
	bestHr: number | null;
}>;

const utcMidnight = (at: number) => Math.floor(at / dayMs) * dayMs;
const recent = (items: readonly HrHistory[], now: number) => {
	const from = now - HR_ESTIMATE_SPAN_DAYS * dayMs;
	return items.filter((item) => Number.isFinite(item.at) && item.at >= from && item.at <= now);
};

/**
 * Threshold heart rate as the heart rate at `ftp` on a least-squares line through the
 * steady stretches of the last 90 days. Returns the reason instead of a value when there
 * are too few stretches, they do not reach near FTP, or heart rate does not follow power.
 */
export function estimateHrAtFtp(
	items: readonly HrHistory[],
	ftp: number,
	now: number
): Result<HrEstimate> {
	if (!Number.isFinite(ftp) || ftp <= 0) return err('Heart rate at FTP needs an FTP.');
	const used = recent(items, now).filter((item) => item.hrPower?.length);
	const points = used.flatMap((item) => item.hrPower!);
	if (points.length < MIN_POINTS)
		return err(
			`Heart rate at FTP needs ${MIN_POINTS} steady 5-minute stretches with power and heart rate in the last ${HR_ESTIMATE_SPAN_DAYS} days; found ${points.length}.`
		);
	const watts = points.map((p) => p.watts);
	const top = Math.max(...watts);
	if (top < ftp * MIN_TOP_SHARE)
		return err(
			`Your steadiest stretches reach ${Math.round(top)} W, under ${Math.round(MIN_TOP_SHARE * 100)}% of your ${ftp} W FTP. Add a few steady tempo or threshold blocks.`
		);
	if (top - Math.min(...watts) < ftp * MIN_POWER_SPAN)
		return err('Your steady stretches are all at about the same power, so heart rate at FTP cannot be read from them.');
	const n = points.length;
	const meanW = watts.reduce((a, b) => a + b, 0) / n;
	const meanH = points.reduce((sum, p) => sum + p.hr, 0) / n;
	let sxy = 0,
		sxx = 0,
		syy = 0;
	for (const p of points) {
		sxy += (p.watts - meanW) * (p.hr - meanH);
		sxx += (p.watts - meanW) ** 2;
		syy += (p.hr - meanH) ** 2;
	}
	const slope = sxy / sxx;
	const r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;
	if (!(slope > 0) || r2 < MIN_R2)
		return err(
			`Heart rate does not follow power closely enough in your rides (r² ${r2.toFixed(2)}, at least ${MIN_R2} needed); a sensor problem or very different conditions are likely.`
		);
	const hr = Math.floor(meanH + slope * (ftp - meanW));
	if (hr < HR_RANGE.min || hr > HR_RANGE.max)
		return err(`The estimated ${hr} bpm is outside the plausible range.`);
	return ok({
		source: 'hr-at-ftp',
		hr,
		effectiveFrom: utcMidnight(Math.min(...used.map((item) => item.at))),
		recordingIds: used.map((item) => item.recordingId),
		ftp,
		points: n,
		r2: Math.round(r2 * 100) / 100,
		bestHr: null
	});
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
		return err(
			`No 20 continuous minutes of heart rate in the last ${HR_ESTIMATE_SPAN_DAYS} days.`
		);
	const hr = Math.floor(best.hr * TWENTY_MINUTE_HR_FACTOR);
	if (hr < HR_RANGE.min || hr > HR_RANGE.max)
		return err(`95% of your best 20 minutes, ${hr} bpm, is outside the plausible range.`);
	return ok({
		source: 'best-20-minutes',
		hr,
		effectiveFrom: utcMidnight(best.item.at),
		recordingIds: [best.item.recordingId],
		ftp: null,
		points: null,
		r2: null,
		bestHr: Math.round(best.hr)
	});
}
