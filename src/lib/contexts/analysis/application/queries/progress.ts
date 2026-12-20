// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../dto';

const DAY_MS = 86_400_000;

/**
 * Build a chronological performance management chart for one sport and load method.
 * Group by UTC day so a change in the viewer's time zone does not change the totals.
 *
 * A day without an activity is a rest day with zero load, as in Banister's model and every
 * PMC: fitness and fatigue decay through it, and the series runs on to today so a break shows
 * as recovery, not as frozen fatigue. Only a day whose activity has no load score is unknown:
 * it is null and the estimate restarts after it, because its real load cannot be known.
 */
function managementChart(records: Recording[], today: number) {
	const days = new Map<number, number | null>();
	for (const record of records) {
		if (record.recordedAt == null) continue;
		const day = Math.floor(record.recordedAt / DAY_MS);
		// Undefined starts a new day; null marks an incomplete day that later scores cannot fix.
		const prior = days.get(day);
		days.set(day, prior === null || record.tss == null ? null : (prior ?? 0) + record.tss);
	}
	if (!days.size) return [];
	const measured = [...days.keys()];
	const first = Math.min(...measured);
	const last = Math.max(today, ...measured);
	let ctl = 0,
		atl = 0;
	const chart: { day: number; ctl: number | null; atl: number | null; tsb: number | null }[] = [];
	for (let day = first; day <= last; day++) {
		const load = days.has(day) ? days.get(day)! : 0;
		if (load === null) {
			ctl = atl = 0;
			chart.push({ day, ctl: null, atl: null, tsb: null });
			continue;
		}
		// Chronic (fitness) and acute (fatigue) estimates respond over 42 and 7 days.
		ctl += (load - ctl) / 42;
		atl += (load - atl) / 7;
		chart.push({ day, ctl, atl, tsb: ctl - atl });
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
 * One chart over every sport that scores load: each day's load from every sport and load method
 * added up, because fatigue from a ride carries into the next run. Load methods are local
 * estimates on one 100-points-per-threshold-hour scale but not identical, so the result names
 * the sports and methods it added. Unscored activities follow the per-sport rules: a missing
 * score makes its day unknown, an activity without a load method is left out. Sports this
 * build does not know are left out rather than scored under another sport's rules.
 */
export const readCombinedProgress =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) => async () => {
		try {
			const scored = (await repo.list()).filter((record) => {
				if (record.simulated) return false;
				const sport = getSport(sportId(record.sport), registry);
				if (!sport.ok || !sport.value.metrics.includes('load')) return false;
				const method = record.loadMethod ?? (sport.value.load === 'powerTSS' ? 'powerTSS' : 'none');
				return method !== 'none';
			});
			const sports = [...new Set(scored.map((record) => sportId(record.sport)))].sort();
			const methods = [...new Set(scored.map((record) => record.loadMethod ?? 'powerTSS'))].sort();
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
}>;

/** One load method's chart series, as readProgress returns it. */
export type PmcSeries = Readonly<{
	method: string;
	days: readonly Readonly<{
		day: number;
		ctl: number | null;
		atl: number | null;
		tsb: number | null;
	}>[];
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
		const day = new Date(last.day * 86_400_000).toISOString().slice(0, 10);
		if (!latest || day > latest.day)
			latest = { sport, method: series.method, day, ctl: last.ctl, atl: last.atl, tsb: last.tsb };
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
	sports: readonly SportId[];
	methods: readonly string[];
}>;

/**
 * Read the newest point of the all-sports load series for the Coach summary and Home: fatigue
 * from a ride carries into the next run. No scored activity in any sport is null.
 */
export const readCombinedForm =
	(repo: RecordingRepository, clock: ClockPort, registry?: SportRegistry) =>
	async (): Promise<Result<CombinedFormDto | null>> => {
		const progress = await readCombinedProgress(repo, clock, registry)();
		if (!progress.ok) return progress;
		const { sports, methods, pmc } = progress.value;
		const latest = latestForm('all', pmc);
		if (!latest) return ok(null);
		const { day, ctl, atl, tsb } = latest;
		return ok({ day, ctl, atl, tsb, sports, methods });
	};
