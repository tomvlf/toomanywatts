// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../dto';

const DAY_MS = 86_400_000;

/** One day of a chart series. */
export type PmcPoint = Readonly<{
	day: number;
	ctl: number | null;
	atl: number | null;
	tsb: number | null;
	/** Activities without a load score in the 42 days up to this one, left out. */
	leftOut?: number;
}>;

/** Chronic (fitness) estimate responds over 42 days. */
const CHRONIC_DAYS = 42;
/** Acute (fatigue) estimate responds over 7 days. */
const ACUTE_DAYS = 7;

/**
 * Build a chronological performance management chart for one sport and load method.
 * Group by UTC day so a change in the viewer's time zone does not change the totals.
 *
 * A day without an activity is a rest day with zero load, as in Banister's model and every
 * PMC: fitness and fatigue decay through it, and the series runs on to today so a break shows
 * as recovery, not as frozen fatigue. An activity without a load score is left out rather
 * than scored as zero or guessed, and the estimate carries on: restarting it would drop all
 * earlier load too. Each point counts the activities left out of its last 42 days, so the
 * reading can say it is low by an unknown amount.
 *
 * Negative TSS values are rejected as invalid; they indicate a data error upstream.
 */
function managementChart(records: Recording[], today: number): PmcPoint[] {
	const loads = new Map<number, number>();
	const unscored: number[] = [];
	for (const record of records) {
		if (record.recordedAt == null) continue;
		// Reject negative TSS as a data error; it must not produce negative fitness.
		if (record.tss != null && record.tss < 0) continue;
		const day = Math.floor(record.recordedAt / DAY_MS);
		if (record.tss == null) {
			unscored.push(day);
		} else {
			loads.set(day, (loads.get(day) ?? 0) + record.tss);
		}
	}
	if (!loads.size && !unscored.length) return [];
	const allDays = [...loads.keys(), ...unscored];
	const first = Math.min(...allDays);
	const last = Math.max(today, ...allDays);
	let ctl = 0,
		atl = 0;
	const chart: PmcPoint[] = [];
	for (let day = first; day <= last; day++) {
		const load = loads.get(day) ?? 0;
		// Chronic (fitness) and acute (fatigue) estimates respond over 42 and 7 days.
		ctl += (load - ctl) / CHRONIC_DAYS;
		atl += (load - atl) / ACUTE_DAYS;
		// Count activities left out in the last 42 days (the chronic window).
		const leftOut = unscored.filter((at) => at <= day && at > day - CHRONIC_DAYS).length;
		chart.push({ day, ctl, atl, tsb: ctl - atl, leftOut });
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
			const days = managementChart(scored, Math.floor(clock.now() / DAY_MS));
			return ok({ sports, methods, pmc: days.length ? [{ method: 'all sports', days }] : [] });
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

/** The latest fitness, fatigue and form estimate of one sport's load series; null fields are unknown. */
export type FormDto = Readonly<{
	sport: SportId;
	method: string;
	/** UTC day of the estimate: today, or the last activity's day if that is later. */
	day: string;
	ctl: number | null;
	atl: number | null;
	tsb: number | null;
	/** Activities without a load score in the last 42 days, left out of the estimate. */
	leftOut?: number;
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
		if (!latest || day > latest.day)
			latest = {
				sport,
				method: series.method,
				day,
				ctl: last.ctl,
				atl: last.atl,
				tsb: last.tsb,
				leftOut: last.leftOut ?? 0
			};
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
	/** Activities without a load score in the last 42 days, left out of the estimate. */
	leftOut?: number;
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
		const { day, ctl, atl, tsb, leftOut } = latest;
		return ok({ day, ctl, atl, tsb, leftOut: leftOut ?? 0, sports, methods });
	};
