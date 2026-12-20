// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../dto';

const DAY_MS = 86_400_000;

/** Details of an activity left out of the PMC for having no load score. */
export type LeftOutActivity = Readonly<{
	id: string;
	day: number;
	sport: string;
}>;

/** One day of a chart series. */
export type PmcPoint = Readonly<{
	day: number;
	/** Raw daily load (sum of TSS for the day). Zero for rest days. Always set by managementChart. */
	load?: number;
	ctl: number | null;
	atl: number | null;
	tsb: number | null;
	/** Activities without a load score in the chronic window, left out. */
	leftOut?: number;
	/** Details of left-out activities in the chronic window (id, day, sport). */
	leftOutDetails?: readonly LeftOutActivity[];
}>;

/** Default chronic (fitness) time constant in days (Banister model, Allen 2019). */
const DEFAULT_CHRONIC_DAYS = 42;
/** Default acute (fatigue) time constant in days (Banister model, Allen 2019). */
const DEFAULT_ACUTE_DAYS = 7;
/** Bounds for individualized constants: research suggests 35-50 chronic, 5-10 acute. */
const CHRONIC_MIN = 35;
const CHRONIC_MAX = 50;
const ACUTE_MIN = 5;
const ACUTE_MAX = 10;

/**
 * Estimate individualized PMC time constants from training history.
 *
 * Athletes with a long, consistent training history adapt faster: their fitness
 * signal is clearer, so shorter time constants track changes more responsively.
 * New or erratic trainers need longer constants to smooth out noise.
 *
 * Returns constants clamped to research-supported bounds. Falls back to defaults
 * when history is too short to estimate from (< 8 weeks).
 */
export function estimateTimeConstants(records: readonly Recording[]): {
	chronicDays: number;
	acuteDays: number;
} {
	const dated = records.filter(
		(r) => r.recordedAt != null && !r.simulated && r.tss != null && r.tss >= 0
	);
	if (dated.length < 3) {
		return { chronicDays: DEFAULT_CHRONIC_DAYS, acuteDays: DEFAULT_ACUTE_DAYS };
	}

	const days = dated.map((r) => Math.floor(r.recordedAt! / DAY_MS));
	const first = Math.min(...days);
	const last = Math.max(...days);
	const spanDays = last - first + 1;

	// Need at least 8 weeks of history to estimate.
	if (spanDays < 56) {
		return { chronicDays: DEFAULT_CHRONIC_DAYS, acuteDays: DEFAULT_ACUTE_DAYS };
	}

	// Compute weekly loads to assess consistency.
	const weeklyLoads = new Map<number, number>();
	for (const r of dated) {
		const week = Math.floor(r.recordedAt! / (7 * DAY_MS));
		weeklyLoads.set(week, (weeklyLoads.get(week) ?? 0) + r.tss!);
	}
	const weeks = [...weeklyLoads.values()];
	if (weeks.length < 4) {
		return { chronicDays: DEFAULT_CHRONIC_DAYS, acuteDays: DEFAULT_ACUTE_DAYS };
	}

	// Coefficient of variation of weekly load: lower = more consistent.
	const mean = weeks.reduce((a, b) => a + b, 0) / weeks.length;
	if (mean <= 0) {
		return { chronicDays: DEFAULT_CHRONIC_DAYS, acuteDays: DEFAULT_ACUTE_DAYS };
	}
	const variance = weeks.reduce((s, w) => s + (w - mean) ** 2, 0) / weeks.length;
	const cv = Math.sqrt(variance) / mean;

	// Training age factor: longer history → shorter constants (faster adaptation).
	// Span of 1 year maps to 0 (full adjustment), 8 weeks maps to 1 (no adjustment).
	const trainingAge = Math.min(1, Math.max(0, 1 - (spanDays - 56) / (365 - 56)));

	// Consistency factor: lower CV → shorter constants.
	// CV of 0.3 (very consistent) maps to 0, CV of 1.5 (erratic) maps to 1.
	const consistency = Math.min(1, Math.max(0, (cv - 0.3) / 1.2));

	// Combined adjustment: 0 = shortest constants, 1 = longest.
	const adjustment = (trainingAge + consistency) / 2;

	const chronicDays = Math.round(CHRONIC_MIN + adjustment * (CHRONIC_MAX - CHRONIC_MIN));
	const acuteDays = Math.round(ACUTE_MIN + adjustment * (ACUTE_MAX - ACUTE_MIN));

	return { chronicDays, acuteDays };
}

/**
 * Build a chronological performance management chart for one sport and load method.
 * Group by UTC day so a change in the viewer's time zone does not change the totals.
 *
 * A day without an activity is a rest day with zero load, as in Banister's model and every
 * PMC: fitness and fatigue decay through it, and the series runs on to today so a break shows
 * as recovery, not as frozen fatigue. An activity without a load score is left out rather
 * than scored as zero or guessed, and the estimate carries on: restarting it would drop all
 * earlier load too. Each point counts the activities left out of its chronic window, so the
 * reading can say it is low by an unknown amount.
 *
 * Negative TSS values are rejected as invalid; they indicate a data error upstream.
 *
 * Time constants default to 42/7 days but can be individualized per athlete.
 */
function managementChart(
	records: Recording[],
	today: number,
	chronicDays = DEFAULT_CHRONIC_DAYS,
	acuteDays = DEFAULT_ACUTE_DAYS
): PmcPoint[] {
	const loads = new Map<number, number>();
	const unscored: LeftOutActivity[] = [];
	for (const record of records) {
		if (record.recordedAt == null) continue;
		// Reject negative TSS as a data error; it must not produce negative fitness.
		if (record.tss != null && record.tss < 0) continue;
		const day = Math.floor(record.recordedAt / DAY_MS);
		if (record.tss == null) {
			unscored.push({ id: record.id, day, sport: record.sport ?? 'unknown' });
		} else {
			loads.set(day, (loads.get(day) ?? 0) + record.tss);
		}
	}
	if (!loads.size && !unscored.length) return [];
	const allDays = [...loads.keys(), ...unscored.map((u) => u.day)];
	const first = Math.min(...allDays);
	const last = Math.max(today, ...allDays);
	let ctl = 0,
		atl = 0;
	const chart: PmcPoint[] = [];
	for (let day = first; day <= last; day++) {
		const load = loads.get(day) ?? 0;
		ctl += (load - ctl) / chronicDays;
		atl += (load - atl) / acuteDays;
		// Count and detail activities left out in the chronic window.
		const windowLeftOut = unscored.filter((u) => u.day <= day && u.day > day - chronicDays);
		chart.push({
			day,
			load,
			ctl,
			atl,
			tsb: ctl - atl,
			leftOut: windowLeftOut.length,
			leftOutDetails: windowLeftOut.length > 0 ? windowLeftOut : undefined
		});
	}
	return chart;
}

/** Return newest-first activity history and separate, comparable chart series for Progress. */
export const readProgress =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) =>
	async (id: SportId) => {
		const sport = getSport(id, registry);
		if (!sport.ok) return sport;
		try {
			const records = (await repo.list())
				.filter((r) => sportId(r.sport) === sport.value.id)
				.sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
			// Simulations can be reopened but cannot contribute to training load.
			const history = records.filter((record) => !record.simulated);
			// Only the legacy power-based history has a known default method.
			const source = (r: Recording) =>
				r.loadMethod ?? (sport.value.load === 'powerTSS' ? 'powerTSS' : 'none');
			const methods = new Set(history.map(source));
			// Estimate individualized time constants from the sport's history.
			const { chronicDays, acuteDays } = estimateTimeConstants(history);
			const pmc = sport.value.metrics.includes('load')
				? Array.from(methods)
						.filter((m) => m !== 'none')
						.map((method) => ({
							method,
							chronicDays,
							acuteDays,
							days: managementChart(
								history.filter((r) => source(r) === method),
								Math.floor(clock.now() / DAY_MS),
								chronicDays,
								acuteDays
							)
						}))
				: [];
			return ok({ records, pmc });
		} catch (error) {
			return err(`Cannot read progress: ${String(error)}`);
		}
	};

/**
 * Priority order for load methods when an activity has multiple scores.
 * Power is the most direct measure; heart rate is the most indirect.
 * Only one method per sport is used in the combined chart to avoid double-counting
 * the same physiological stress measured in different ways.
 */
const METHOD_PRIORITY: readonly string[] = ['powerTSS', 'rTSS', 'hrTSS', 'trimp'];

/**
 * Pick the primary load method for a sport from the methods present in its history.
 * Returns the highest-priority method found, or null if none are usable.
 */
function primaryMethod(methods: ReadonlySet<string>): string | null {
	for (const preferred of METHOD_PRIORITY) {
		if (methods.has(preferred)) return preferred;
	}
	// Fall back to any known method not in the priority list.
	for (const method of methods) {
		if (method !== 'none') return method;
	}
	return null;
}

/**
 * One chart over every sport that scores load, using one primary load method per sport.
 * Each sport contributes only its primary method's load, so the same workout scored by
 * both power and heart rate is counted once, not twice. Fatigue from a ride carries into
 * the next run, so sports are summed — but methods within a sport are not, because they
 * measure the same stress in different ways. The result names the sports and the primary
 * method each one used. Activities without a load score are left out and counted per day.
 */
export const readCombinedProgress =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) => async () => {
		try {
			const all = (await repo.list()).filter((record) => {
				if (record.simulated) return false;
				const sport = getSport(sportId(record.sport), registry);
				if (!sport.ok || !sport.value.metrics.includes('load')) return false;
				return true;
			});

			// Group by sport to pick a primary method for each.
			const bySport = new Map<string, Recording[]>();
			for (const record of all) {
				const sport = sportId(record.sport);
				const group = bySport.get(sport) ?? [];
				group.push(record);
				bySport.set(sport, group);
			}

			// For each sport, keep only recordings matching its primary method.
			// Activities without a load score are kept so they can be counted as left out.
			const scored: Recording[] = [];
			const sports: string[] = [];
			const methods: string[] = [];
			for (const [sport, records] of bySport) {
				const descriptor = getSport(sport, registry);
				if (!descriptor.ok) continue;
				const methodOf = (r: Recording) =>
					r.loadMethod ?? (descriptor.value.load === 'powerTSS' ? 'powerTSS' : 'none');
				const presentMethods = new Set(records.map(methodOf).filter((m) => m !== 'none'));
				const primary = primaryMethod(presentMethods);
				if (!primary) continue;
				sports.push(sport);
				methods.push(primary);
				for (const record of records) {
					const m = methodOf(record);
					// Keep records matching the primary method, plus unscored ones (tss == null)
					// so they can be tracked as left out.
					if (m === primary || record.tss == null) {
						scored.push(record);
					}
				}
			}

			sports.sort();
			methods.sort();
			// Estimate individualized time constants from all scored history.
			const { chronicDays, acuteDays } = estimateTimeConstants(scored);
			const days = managementChart(
				scored,
				Math.floor(clock.now() / DAY_MS),
				chronicDays,
				acuteDays
			);
			return ok({
				sports,
				methods,
				pmc: days.length ? [{ method: 'all sports', chronicDays, acuteDays, days }] : []
			});
		} catch (error) {
			return err(`Cannot read progress: ${String(error)}`);
		}
	};

/** Resolve a detail-page link, distinguishing a missing local activity from unreadable storage. */
export const readActivity = (repo: RecordingRepository) => async (id: string) => {
	try {
		const record = await repo.get(id);
		return record ? ok(record) : err('Activity not found.');
	} catch (error) {
		return err(`Cannot read activity: ${String(error)}`);
	}
};

/** Confidence level for a PMC estimate based on data quantity and quality. */
export type PmcConfidence = 'low' | 'medium' | 'high';

/**
 * Assess confidence in a PMC estimate from the underlying data.
 * High: 8+ weeks of history, few gaps, consistent recording.
 * Medium: 4-8 weeks, or some gaps.
 * Low: < 4 weeks, many gaps, or many unscored activities.
 */
export function assessConfidence(days: readonly PmcPoint[], totalDays: number): PmcConfidence {
	if (days.length === 0) return 'low';
	const scoredDays = days.filter((d) => d.ctl !== null).length;
	const coverage = scoredDays / Math.max(1, totalDays);
	const avgLeftOut = days.reduce((s, d) => s + (d.leftOut ?? 0), 0) / Math.max(1, days.length);

	if (totalDays >= 56 && coverage >= 0.8 && avgLeftOut < 0.5) return 'high';
	if (totalDays >= 28 && coverage >= 0.5 && avgLeftOut < 2) return 'medium';
	return 'low';
}

/** The latest fitness, fatigue and form estimate of one sport's load series; null fields are unknown. */
export type FormDto = Readonly<{
	sport: SportId;
	method: string;
	/** UTC day of the estimate: today, or the last activity's day if that is later. */
	day: string;
	ctl: number | null;
	atl: number | null;
	tsb: number | null;
	/** Activities without a load score in the chronic window, left out of the estimate. */
	leftOut?: number;
	/** Confidence in this estimate based on data quantity and quality. */
	confidence?: PmcConfidence;
	/** Individualized chronic time constant in days. */
	chronicDays?: number;
	/** Individualized acute time constant in days. */
	acuteDays?: number;
}>;

/** One load method's chart series, as readProgress returns it. */
export type PmcSeries = Readonly<{
	method: string;
	days: readonly PmcPoint[];
	/** Individualized chronic time constant used for this series. */
	chronicDays?: number;
	/** Individualized acute time constant used for this series. */
	acuteDays?: number;
}>;

/**
 * The newest point across a sport's load series. With several load methods the one measured
 * most recently wins; no series with a day is null.
 */
export function latestForm(sport: SportId, pmc: readonly PmcSeries[]): FormDto | null {
	let latest: FormDto | null = null;
	for (const series of pmc) {
		const last = series.days[series.days.length - 1];
		if (!last) continue;
		const day = new Date(last.day * DAY_MS).toISOString().slice(0, 10);
		if (!latest || day > latest.day) {
			const totalDays = series.days.length;
			latest = {
				sport,
				method: series.method,
				day,
				ctl: last.ctl,
				atl: last.atl,
				tsb: last.tsb,
				leftOut: last.leftOut ?? 0,
				confidence: assessConfidence(series.days, totalDays),
				chronicDays: series.chronicDays,
				acuteDays: series.acuteDays
			};
		}
	}
	return latest;
}

/** The newest all-sports fitness, fatigue and form, with the sports and load methods it added up. */
export type CombinedFormDto = Readonly<{
	/** UTC day of the estimate: today, or the last activity's day if that is later. */
	day: string;
	ctl: number | null;
	atl: number | null;
	tsb: number | null;
	/** Activities without a load score in the chronic window, left out of the estimate. */
	leftOut?: number;
	/** Confidence in this estimate based on data quantity and quality. */
	confidence?: PmcConfidence;
	/** Individualized chronic time constant in days. */
	chronicDays?: number;
	/** Individualized acute time constant in days. */
	acuteDays?: number;
	sports: readonly SportId[];
	methods: readonly string[];
}>;

/**
 * Read the newest point of the all-sports load series for the Coach summary and Home: fatigue
 * from a ride carries into the next run. Each sport contributes only its primary load method,
 * so the same workout is never double-counted across methods.
 */
export const readCombinedForm =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) =>
	async (): Promise<Result<CombinedFormDto | null>> => {
		const progress = await readCombinedProgress(repo, clock, registry)();
		if (!progress.ok) return progress;
		const { sports, methods, pmc } = progress.value;
		const latest = latestForm('all', pmc);
		if (!latest) return ok(null);
		const { day, ctl, atl, tsb, leftOut, confidence, chronicDays, acuteDays } = latest;
		return ok({
			day,
			ctl,
			atl,
			tsb,
			leftOut: leftOut ?? 0,
			confidence,
			chronicDays,
			acuteDays,
			sports,
			methods
		});
	};

/**
 * Acute:Chronic Workload Ratio (ACWR) from raw daily load.
 *
 * ACWR = acute load (7-day rolling avg of daily TSS) / chronic load (28-day rolling avg).
 * Commonly used thresholds: 0.8-1.3 "sweet spot", >1.5 "danger zone".
 *
 * Uses raw daily load (not EMA-smoothed CTL/ATL), matching the standard definition
 * used in the sports science literature (Gabbett 2016, impellizzeri 2020).
 *
 * WARNING: ACWR has significant methodological criticism [Impellizzeri 2020]
 * and is NOT validated as an injury predictor. This is provided as an
 * experimental reference only, clearly labeled as such. The coach does not
 * use ACWR for any decisions.
 */
export function computeAcwr(days: readonly PmcPoint[]): {
	acwr: number | null;
	zone: 'low' | 'sweet-spot' | 'high' | 'danger' | 'unknown';
} {
	if (days.length < 28) return { acwr: null, zone: 'unknown' };

	const recent = days.slice(-28);
	const acuteWindow = recent.slice(-7);

	// Standard ACWR: rolling averages of RAW daily load, not EMA values.
	const acuteLoad = acuteWindow.reduce((s, d) => s + (d.load ?? 0), 0) / acuteWindow.length;
	const chronicLoad = recent.reduce((s, d) => s + (d.load ?? 0), 0) / recent.length;

	if (chronicLoad <= 0) return { acwr: null, zone: 'unknown' };

	const acwr = acuteLoad / chronicLoad;
	let zone: 'low' | 'sweet-spot' | 'high' | 'danger';
	if (acwr < 0.8) zone = 'low';
	else if (acwr <= 1.3) zone = 'sweet-spot';
	else if (acwr <= 1.5) zone = 'high';
	else zone = 'danger';

	return { acwr, zone };
}
