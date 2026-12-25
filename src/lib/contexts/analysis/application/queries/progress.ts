// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { RecordingSummary } from '../../domain/recording-summary';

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

/**
 * Fitness and fatigue time constants in days (Banister model, Allen 2019), the same for
 * everyone. Personal constants need repeated performance tests to fit, which are not here.
 */
const CHRONIC_DAYS = 42;
const ACUTE_DAYS = 7;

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
 */
function managementChart(records: RecordingSummary[], today: number): PmcPoint[] {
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
		ctl += (load - ctl) / CHRONIC_DAYS;
		atl += (load - atl) / ACUTE_DAYS;
		// Count and detail activities left out in the chronic window.
		const windowLeftOut = unscored.filter((u) => u.day <= day && u.day > day - CHRONIC_DAYS);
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
			const records = (await repo.summaries())
				.filter((r) => sportId(r.sport) === sport.value.id)
				.sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
			// Simulations can be reopened but cannot contribute to training load.
			const history = records.filter((record) => !record.simulated);
			// Only the legacy power-based history has a known default method.
			const source = (r: RecordingSummary) =>
				r.loadMethod ?? (sport.value.load === 'powerTSS' ? 'powerTSS' : 'none');
			const methods = new Set(history.map(source));
			const pmc = sport.value.metrics.includes('load')
				? Array.from(methods)
						.filter((m) => m !== 'none')
						.map((method) => ({
							method,
							days: managementChart(
								history.filter((r) => source(r) === method),
								Math.floor(clock.now() / DAY_MS)
							)
						}))
				: [];
			return ok({ records, pmc });
		} catch (error) {
			return err(`Cannot read progress: ${String(error)}`);
		}
	};

/**
 * One chart over every sport that scores load. An activity has exactly one load, from the
 * best method its sensors allowed, so adding every scored activity counts none twice, also
 * when a sport mixes methods. Fatigue from a ride carries into the next run, so sports are
 * summed. The result names the sports and the methods that contributed. Activities without
 * a load score, or with one of unknown origin, are left out and counted per day.
 */
export const readCombinedProgress =
	(repo: Pick<RecordingRepository, 'summaries'>, clock: ClockPort, registry?: SportRegistry) =>
	async () => {
		try {
			const records: RecordingSummary[] = [];
			const sports = new Set<string>();
			const methods = new Set<string>();
			for (const record of await repo.summaries()) {
				if (record.simulated) continue;
				const id = sportId(record.sport);
				const sport = getSport(id, registry);
				if (!sport.ok || !sport.value.metrics.includes('load')) continue;
				const method = record.loadMethod ?? (sport.value.load === 'powerTSS' ? 'powerTSS' : 'none');
				if (record.tss == null || method === 'none') {
					records.push({ ...record, tss: null });
					continue;
				}
				records.push(record);
				sports.add(id);
				methods.add(method);
			}
			// Without a single scored activity there is no estimate, only unknown load.
			const days = sports.size ? managementChart(records, Math.floor(clock.now() / DAY_MS)) : [];
			return ok({
				sports: [...sports].sort(),
				methods: [...methods].sort(),
				pmc: days.length ? [{ method: 'all sports', days }] : []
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
}>;

/** One load method's chart series, as readProgress returns it. */
export type PmcSeries = Readonly<{
	method: string;
	days: readonly PmcPoint[];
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
				confidence: assessConfidence(series.days, totalDays)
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
	sports: readonly SportId[];
	methods: readonly string[];
}>;

/**
 * Read the newest point of the all-sports load series for the Coach summary and Home: fatigue
 * from a ride carries into the next run, and every scored activity counts once.
 */
export const readCombinedForm =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) =>
	async (): Promise<Result<CombinedFormDto | null>> => {
		const progress = await readCombinedProgress(repo, clock, registry)();
		if (!progress.ok) return progress;
		const { sports, methods, pmc } = progress.value;
		const latest = latestForm('all', pmc);
		if (!latest) return ok(null);
		const { day, ctl, atl, tsb, leftOut, confidence } = latest;
		return ok({
			day,
			ctl,
			atl,
			tsb,
			leftOut: leftOut ?? 0,
			confidence,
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
