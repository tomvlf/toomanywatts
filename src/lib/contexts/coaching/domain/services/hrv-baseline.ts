// SPDX-License-Identifier: Apache-2.0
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
/** The smallest worthwhile change: half a standard deviation of the baseline. */
export const HRV_SWC = 0.5;

/** Unavailable with a reason, or the comparison and whether today counts as low. */
export type HrvBaseline =
	| Readonly<{ status: 'unavailable'; reason: string }>
	| Readonly<{
			status: 'normal' | 'low';
			/** 7-day mean of ln rMSSD. */
			recent: number;
			/** 60-day mean and sample standard deviation of ln rMSSD. */
			mean: number;
			sd: number;
			readings: number;
	  }>;

/**
 * Compare the 7-day mean of ln rMSSD with the athlete's own 60 days ending today.
 * Low means below the baseline mean by more than half its standard deviation.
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
	const mean = average(values);
	const sd = Math.sqrt(
		values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1)
	);
	const recent = average(recentValues);
	return {
		status: recent < mean - HRV_SWC * sd ? 'low' : 'normal',
		recent,
		mean,
		sd,
		readings: values.length
	};
}

const average = (values: readonly number[]) =>
	values.reduce((sum, value) => sum + value, 0) / values.length;
