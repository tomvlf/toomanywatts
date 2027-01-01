// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares heart rate variability (HRV) with what is normal for this athlete. HRV is how much the
 * time between heartbeats varies; a clear drop can mean that the body has not recovered.
 */

import type { MorningHrv } from '../model';
import { addDays } from './dates';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Days in the personal baseline (Plews et al. 2013, doi:10.1007/s40279-013-0071-8). */
export const HRV_BASELINE_DAYS = 60;
/** Readings the baseline needs before its spread means anything. */
export const HRV_MIN_READINGS = 14;
/** Readings needed inside the 7-day window for a rolling mean. */
export const HRV_MIN_RECENT = 3;
/** The newest reading must be at most this many days old. */
export const HRV_FRESH_DAYS = 3;
/** The smallest worthwhile change: half a robust (MAD-based) standard deviation of the baseline. */
export const HRV_SWC = 0.5;
/** The smallest spread of ln rMSSD used, about 3%: a steadier baseline is mostly rounding. */
export const HRV_MIN_SPREAD = 0.03;

/** Unavailable with a reason, or the comparison and whether today counts as low. */
export type HrvBaseline =
	/** There are too few or too old readings. */
	| Readonly<{ status: 'unavailable'; reason: string }>
	| Readonly<{
			/** Whether today is normal or low. */
			status: 'normal' | 'low';
			/** 7-day mean of ln rMSSD. */
			recent: number;
			/** 60-day median of ln rMSSD (robust to outliers). */
			median: number;
			/** Robust spread: 1.4826 × median absolute deviation of ln rMSSD. */
			robustSd: number;
			/** How many readings there were. */
			readings: number;
	  }>;

/** Median of a non-empty array. */
function medianOf(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Robust estimate of standard deviation using the median absolute deviation (MAD).
 * The constant 1.4826 makes MAD consistent with SD for normally distributed data.
 * Unlike mean/SD, a single outlier does not inflate the spread and mask a real drop.
 */
function robustSdOf(values: readonly number[]): number {
	const med = medianOf(values);
	const deviations = values.map((v) => Math.abs(v - med));
	return 1.4826 * medianOf(deviations);
}

/**
 * Compare the 7-day mean of ln rMSSD with the athlete's own 60 days ending today.
 * Low means below the baseline median by more than half its robust spread (MAD-based), or half of
 * `HRV_MIN_SPREAD` for a baseline that is steadier than that.
 * Uses median and MAD instead of mean and SD so a single outlier reading (sensor error,
 * illness, alcohol) cannot inflate the baseline spread and mask a genuine HRV drop.
 * Days are local day strings; a missing HRV value is skipped, never filled in.
 */
export function hrvBaseline(morning: readonly MorningHrv[], today: string): HrvBaseline {
	const first = addDays(today, -(HRV_BASELINE_DAYS - 1));
	const readings = morning
		.filter((item) => item.day >= first && item.day <= today && item.hrv !== null && item.hrv > 0)
		.map((item) => ({ day: item.day, ln: Math.log(item.hrv!) }));
	if (readings.length < HRV_MIN_READINGS)
		return {
			status: 'unavailable',
			reason: `HRV needs ${HRV_MIN_READINGS} morning readings in ${HRV_BASELINE_DAYS} days; ${readings.length} found.`
		};
	const newest = readings.reduce((a, b) => (a.day > b.day ? a : b)).day;
	if (newest < addDays(today, -(HRV_FRESH_DAYS - 1)))
		return {
			status: 'unavailable',
			reason: `The newest HRV reading is older than ${HRV_FRESH_DAYS} days.`
		};
	const weekStart = addDays(today, -6);
	const recentValues = readings.filter((item) => item.day >= weekStart).map((item) => item.ln);
	if (recentValues.length < HRV_MIN_RECENT)
		return {
			status: 'unavailable',
			reason: `HRV needs ${HRV_MIN_RECENT} readings in the last 7 days; ${recentValues.length} found.`
		};
	const values = readings.map((item) => item.ln);
	// Robust baseline: median and MAD-based spread, not mean and SD.
	const median = medianOf(values);
	const robustSd = robustSdOf(values);
	const recent = average(recentValues);
	// Whole milliseconds and a steady heart make the spread almost zero; without a smallest spread
	// every tiny dip would then count as low.
	const effectiveSd = Math.max(robustSd, HRV_MIN_SPREAD);
	return {
		status: recent < median - HRV_SWC * effectiveSd ? 'low' : 'normal',
		recent,
		median,
		robustSd,
		readings: values.length
	};
}

/** The average of a list. */
const average = (values: readonly number[]) =>
	values.reduce((sum, value) => sum + value, 0) / values.length;
