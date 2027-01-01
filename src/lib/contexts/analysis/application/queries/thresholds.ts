// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the athlete's thresholds and body weight, and estimates new ones from saved activities.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	getSport,
	sportId,
	SPORTS,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import type { Recording } from '../../domain/model';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import {
	estimateCriticalSpeed,
	estimateFromTest,
	PACE_ESTIMATE_SPAN_DAYS,
	type PaceEstimate,
	type RunPaceCurve
} from '../../domain/pace-estimate';
import {
	CSS_ESTIMATE_SPAN_DAYS,
	estimateCss,
	type CssEstimate,
	type SwimEffortCurve
} from '../../domain/css-estimate';
import {
	estimateFromBestHr,
	estimateHrAtFtp,
	estimateHrAtPace,
	type HrEstimate,
	type HrHistory
} from '../../domain/hr-estimate';
import { HR_ESTIMATE_SPAN_DAYS } from '../../domain/hr-estimate';
import {
	bodyWeightAt,
	resolveThresholds,
	weighedEntries,
	type ResolvedThresholds,
	type ThresholdEntry
} from '../../domain/thresholds';
import { fullBetween } from './full-recordings';

/** One sport's threshold history, newest first. */
export const readThresholdHistory =
	(repo: ThresholdHistoryRepository) =>
	async (sport: SportId): Promise<Result<ThresholdEntry[]>> => {
		try {
			const key = sportId(sport);
			return ok(
				(await repo.list())
					.filter((entry) => sportId(entry.sport) === key)
					.sort((a, b) => b.effectiveFrom - a.effectiveFrom)
			);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
	};

/** Every entry with a body weight, newest first: weight belongs to the athlete, not to a sport. */
export const readWeightHistory =
	(repo: ThresholdHistoryRepository) => async (): Promise<Result<ThresholdEntry[]>> => {
		try {
			return ok(weighedEntries(await repo.list()));
		} catch (error) {
			return err(`Cannot read your body weight: ${String(error)}`);
		}
	};

/** The thresholds in effect for one sport at one moment, per value, with their entries. */
export const readThresholdsInEffect =
	(repo: ThresholdHistoryRepository) =>
	async (sport: SportId, at: number): Promise<Result<ResolvedThresholds>> => {
		try {
			return ok(resolveThresholds(await repo.list(), sport, at));
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
	};

/** The athlete's body weight in kg at one moment, from the newest weighed entry; null if none. */
export const readBodyWeight =
	(repo: ThresholdHistoryRepository) =>
	async (at: number): Promise<Result<number | null>> => {
		try {
			return ok(bodyWeightAt(await repo.list(), at));
		} catch (error) {
			return err(`Cannot read your body weight: ${String(error)}`);
		}
	};

/** What Settings can offer for one pace sport: a critical-speed estimate or why not, and test runs. */
export type PaceEstimates = Readonly<{
	/** The estimate from the best short efforts, or why there is none. */
	criticalSpeed: Result<PaceEstimate>;
	/** Runs of the last 90 days with 30 continuous minutes of pace, newest first. */
	tests: readonly PaceEstimate[];
	css?: Result<CssEstimate>;
}>;

/**
 * Threshold pace estimates from the pace curves the background analysis stored. Reads
 * recording summaries only, never samples; simulations and undated recordings never
 * count. Nothing is saved here; the athlete reviews an estimate before keeping it.
 */
export const readPaceEstimates =
	(recordings: RecordingRepository, clock: ClockPort) =>
	async (sport: SportId): Promise<Result<PaceEstimates>> => {
		const key = sportId(sport);
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		try {
			if (key === 'swim') {
				const swims: SwimEffortCurve[] = (
					await fullBetween(recordings, key, now - CSS_ESTIMATE_SPAN_DAYS * 86_400_000, now)
				).flatMap((row) =>
					!row.simulated &&
					sportId(row.sport ?? 'ride') === key &&
					typeof row.recordedAt === 'number' &&
					row.performance?.distanceEfforts?.length
						? [
								{
									recordingId: row.id,
									at: row.recordedAt,
									distanceEfforts: row.performance.distanceEfforts
								}
							]
						: []
				);
				return ok({
					criticalSpeed: err('Swimming uses CSS from distance efforts.'),
					tests: [],
					css: estimateCss(swims, now)
				});
			}
			const runs: RunPaceCurve[] = (
				await fullBetween(recordings, key, now - PACE_ESTIMATE_SPAN_DAYS * 86_400_000, now)
			).flatMap((row) =>
				!row.simulated &&
				sportId(row.sport ?? 'ride') === key &&
				typeof row.recordedAt === 'number' &&
				row.performance?.paceCurve?.length
					? [{ recordingId: row.id, at: row.recordedAt, paceCurve: row.performance.paceCurve }]
					: []
			);
			const since = now - PACE_ESTIMATE_SPAN_DAYS * 86_400_000;
			const tests = runs
				.filter((run) => run.at >= since && run.at <= now)
				.sort((a, b) => b.at - a.at)
				.flatMap((run) => {
					const estimate = estimateFromTest(run);
					return estimate.ok ? [estimate.value] : [];
				});
			return ok({ criticalSpeed: estimateCriticalSpeed(runs, now), tests });
		} catch (error) {
			return err(`Cannot read your activities: ${String(error)}`);
		}
	};

/** What Athlete can offer for one heart rate sport: each estimate, or why there is none. */
export type HrEstimates = Readonly<{
	/** Heart rate at the FTP in effect; null for sports without power. */
	atFtp: Result<HrEstimate> | null;
	/** Heart rate at the threshold pace in effect; null for sports without pace. */
	atPace: Result<HrEstimate> | null;
	/** 95% of the best 20 minutes, or why there is no estimate. */
	bestTwenty: Result<HrEstimate>;
}>;

/**
 * Threshold heart rate estimates from the heart rate the background analysis stored.
 * Reads recording summaries and the FTP in effect now, never samples; simulations and
 * undated recordings never count. Nothing is saved here; the athlete reviews first.
 */
export const readHrEstimates =
	(
		recordings: RecordingRepository,
		thresholds: ThresholdHistoryRepository,
		clock: ClockPort,
		registry: SportRegistry = SPORTS
	) =>
	async (sport: SportId): Promise<Result<HrEstimates>> => {
		const descriptor = getSport(sportId(sport), registry);
		if (!descriptor.ok) return descriptor;
		if (!descriptor.value.outdoorSensors.includes('hr'))
			return err(`${descriptor.value.label} does not use heart rate.`);
		const key = descriptor.value.id;
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		try {
			const [rows, entries] = await Promise.all([
				fullBetween(recordings, key, now - HR_ESTIMATE_SPAN_DAYS * 86_400_000, now),
				thresholds.list()
			]);
			return ok(hrEstimatesFrom(rows, entries, key, descriptor.value.unit, now));
		} catch (error) {
			return err(`Cannot read your activities: ${String(error)}`);
		}
	};

/**
 * Every threshold heart rate estimate of one heart rate sport from saved summaries and the
 * thresholds in effect at `now`: heart rate at FTP for watts sports, at threshold pace for
 * pace sports, and 95% of the best 20 minutes. Pure; shared with the threshold overview.
 */
export function hrEstimatesFrom(
	rows: readonly Recording[],
	entries: readonly ThresholdEntry[],
	key: SportId,
	unit: 'watts' | 'pace',
	now: number
): HrEstimates {
	const items: HrHistory[] = rows.flatMap((row) =>
		!row.simulated &&
		sportId(row.sport ?? 'ride') === key &&
		typeof row.recordedAt === 'number' &&
		(row.performance?.hrCurve?.length ||
			row.performance?.hrPower?.length ||
			row.performance?.hrSpeed?.length)
			? [
					{
						recordingId: row.id,
						at: row.recordedAt,
						hrCurve: row.performance.hrCurve,
						hrPower: row.performance.hrPower,
						hrSpeed: row.performance.hrSpeed
					}
				]
			: []
	);
	const inEffect = resolveThresholds(entries, key, now).thresholds;
	let atFtp: Result<HrEstimate> | null = null;
	let atPace: Result<HrEstimate> | null = null;
	if (unit === 'watts')
		atFtp =
			inEffect.ftp === undefined
				? err('Heart rate at FTP needs an FTP.')
				: estimateHrAtFtp(items, inEffect.ftp, now);
	else
		atPace =
			inEffect.paceSeconds === undefined
				? err('Heart rate at threshold pace needs a threshold pace.')
				: estimateHrAtPace(items, inEffect.paceSeconds, now);
	return { atFtp, atPace, bestTwenty: estimateFromBestHr(items, now) };
}
