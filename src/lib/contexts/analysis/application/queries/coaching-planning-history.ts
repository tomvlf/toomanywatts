// SPDX-License-Identifier: Apache-2.0
import {
	defaultSport,
	getSport,
	sportId,
	type LoadStrategy,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { resolveThresholds, type ThresholdEntry } from '../../domain/thresholds';
import type { RecordingSummary } from '../../domain/recording-summary';
import type { CoachingPlanningHistoryDto } from '../dto';

/** The public query behind Coaching's PlanningHistoryReader ACL: one dated snapshot per sport. */
export type ReadCoachingPlanningHistory = () => Promise<
	Result<readonly CoachingPlanningHistoryDto[]>
>;

/** Four weeks of dated recordings, ending today. */
const WINDOW_DAYS = 28;
/** Single-session spikes are judged against the longest session of the prior 30 days. */
const LONGEST_WINDOW_DAYS = 30;
/** PMC time constants (Banister impulse response, Allen 2019 defaults), as in progress. */
const CHRONIC_DAYS = 42;
const ACUTE_DAYS = 7;
/** Load averages look back at most this far; older load has decayed away. */
const LOAD_AVERAGE_DAYS = 365;
const DAY_MS = 86_400_000;

/**
 * Project each recorded sport's recent training history for plan generation.
 * Simulations and undated recordings never contribute; unknown measurements stay
 * null instead of zero. Sufficiency is this adapter's explicit assessment: positive
 * recent volume plus a usable calibration for the group's load method: an FTP for
 * powerTSS, or for rTSS a threshold pace in effect on the snapshot date (from the
 * Settings history, else the newest session-typed pace).
 *
 * The windows end today, not at the newest recording: a day without an activity is rest,
 * so a break lowers recent volume instead of freezing it at the last ride's level, and the
 * snapshot is dated today. A sport keeps its snapshot through a break, with zero minutes
 * once the window holds none of its activities.
 */
export const readCoachingPlanningHistory =
	(
		repository: RecordingRepository,
		clock: ClockPort,
		registry?: SportRegistry,
		thresholdHistory?: ThresholdHistoryRepository
	): ReadCoachingPlanningHistory =>
	async () => {
		try {
			const records = (await repository.summaries()).filter(dated);
			const entries: readonly ThresholdEntry[] = thresholdHistory
				? await thresholdHistory.list()
				: [];
			for (const recording of records) {
				if (!validMeasurements(recording))
					return err(`Recording ${recording.id} contains invalid planning measurements.`);
			}
			const now = clock.now();
			const asOfDate = new Date(now).toISOString().slice(0, 10);
			const windowStart = Date.parse(`${asOfDate}T00:00:00Z`) - (WINDOW_DAYS - 1) * DAY_MS;
			const longestStart = Date.parse(`${asOfDate}T00:00:00Z`) - (LONGEST_WINDOW_DAYS - 1) * DAY_MS;
			const sports = new Map<
				string,
				{ newest: RecordingSummary; recordings: RecordingSummary[] }
			>();
			for (const recording of records) {
				const sport = sportId(recording.sport);
				const group = sports.get(sport);
				if (group) {
					group.recordings.push(recording);
					if (recording.recordedAt! > group.newest.recordedAt!) group.newest = recording;
				} else sports.set(sport, { newest: recording, recordings: [recording] });
			}
			const history: CoachingPlanningHistoryDto[] = [];
			for (const [sport, group] of sports) {
				const descriptor = getSport(sport, registry);
				if (!descriptor.ok) return descriptor;
				const recent = group.recordings.filter((recording) => recording.recordedAt! >= windowStart);
				const durations = recent.flatMap((recording) =>
					recording.durationMinutes == null ? [] : [recording.durationMinutes]
				);
				// No activity in the window is four weeks of rest; activities without a
				// duration leave the volume unknown.
				const minutes = recent.length ? sumPerWeek(durations) : 0;
				const longestDurations = group.recordings.flatMap((recording) =>
					recording.recordedAt! >= longestStart && recording.durationMinutes != null
						? [recording.durationMinutes]
						: []
				);
				const longest = longestDurations.length ? Math.max(...longestDurations) : null;
				// The newest calibration actually used on a saved ride; null when no ride carried one.
				let ftpSource: RecordingSummary | null = null;
				for (const recording of group.recordings) {
					if (
						(recording.thresholds?.ftp ?? 0) > 0 &&
						(!ftpSource || recording.recordedAt! > ftpSource.recordedAt!)
					)
						ftpSource = recording;
				}
				const ftpWatts = ftpSource?.thresholds?.ftp ?? null;
				const pace = paceInEffect(entries, group.recordings, sport, now);
				// Only the legacy power-based history has a known default method.
				const method = (recording: RecordingSummary): LoadStrategy =>
					recording.loadMethod ?? (descriptor.value.load === 'powerTSS' ? 'powerTSS' : 'none');
				const tssByMethod = new Map<LoadStrategy, number[]>();
				for (const recording of recent) {
					if (recording.tss == null) continue;
					const values = tssByMethod.get(method(recording)) ?? [];
					values.push(recording.tss);
					tssByMethod.set(method(recording), values);
				}
				// Through a break the newest activity's method keeps the sport in the history.
				const methods = recent.length ? recent.map(method) : [method(group.newest)];
				for (const loadMethod of [...new Set(methods)].sort()) {
					const sufficiency = sufficiencyOf(loadMethod, minutes, ftpWatts, pace.seconds);
					// PMC load averages for this method over the whole dated history, ending
					// today: days without a scored recording count as zero load, unscored
					// recordings are left out, and the averages never mix load methods.
					const daily = new Map<string, number>();
					for (const recording of group.recordings) {
						if (recording.tss == null || method(recording) !== loadMethod) continue;
						const day = new Date(recording.recordedAt!).toISOString().slice(0, 10);
						daily.set(day, (daily.get(day) ?? 0) + recording.tss);
					}
					let acuteTss: number | null = null;
					let chronicTss: number | null = null;
					if (daily.size) {
						const first = [...daily.keys()].sort()[0]!;
						const asOfTs = Date.parse(`${asOfDate}T00:00:00Z`);
						const start = Math.max(
							Date.parse(`${first}T00:00:00Z`),
							asOfTs - (LOAD_AVERAGE_DAYS - 1) * DAY_MS
						);
						if (start <= asOfTs) {
							let ctl = 0;
							let atl = 0;
							for (let t = start; t <= asOfTs; t += DAY_MS) {
								const load = daily.get(new Date(t).toISOString().slice(0, 10)) ?? 0;
								ctl += (load - ctl) / CHRONIC_DAYS;
								atl += (load - atl) / ACUTE_DAYS;
							}
							acuteTss = Math.round(atl);
							chronicTss = Math.round(ctl);
						}
					}
					history.push({
						sport,
						loadMethod,
						asOf: asOfDate,
						sufficiency,
						// Non-power methods need an explicit calibration confirmation downstream.
						...(loadMethod === 'rTSS' && sufficiency === 'supported' && { calibrated: true }),
						ftpWatts,
						thresholdPaceSeconds: pace.seconds,
						thresholdPaceSource: pace.source,
						recentWeeklyMinutes: minutes,
						recentWeeklyTss: recent.length ? sumPerWeek(tssByMethod.get(loadMethod) ?? []) : 0,
						longestSessionMinutes: longest,
						acuteTss,
						chronicTss
					});
				}
			}
			history.sort(bySportThenMethod);
			return ok(history);
		} catch (error) {
			return err(`Cannot read training history from Analysis: ${describeError(error)}`);
		}
	};

/** Simulations and undated activities prove nothing about a dated training history. */
function dated(recording: RecordingSummary): boolean {
	return (
		!recording.simulated &&
		typeof recording.recordedAt === 'number' &&
		Number.isFinite(recording.recordedAt)
	);
}

/**
 * Supported needs positive recent volume and a method this stored data can calibrate:
 * power-based history with a known FTP, or pace-based history with a threshold pace.
 * Other methods need a calibration confirmation this app cannot make yet, and history
 * without any measured volume cannot be assessed.
 */
function sufficiencyOf(
	loadMethod: LoadStrategy,
	recentWeeklyMinutes: number | null,
	ftpWatts: number | null,
	paceSeconds: number | null
): CoachingPlanningHistoryDto['sufficiency'] {
	if (recentWeeklyMinutes === null) return 'missing';
	if (recentWeeklyMinutes <= 0) return 'limited';
	if (loadMethod === 'powerTSS' && ftpWatts !== null && ftpWatts > 0) return 'supported';
	if (loadMethod === 'rTSS' && paceSeconds !== null && paceSeconds > 0) return 'supported';
	return 'limited';
}

/**
 * The threshold pace in effect at the snapshot: the Settings history entry for this
 * sport dated on or before it, or else the newest pace typed for a session. Null when
 * neither exists; a cycling FTP never stands in for it.
 */
function paceInEffect(
	entries: readonly ThresholdEntry[],
	recordings: readonly RecordingSummary[],
	sport: string,
	asOf: number
): { seconds: number | null; source: CoachingPlanningHistoryDto['thresholdPaceSource'] } {
	const resolved = resolveThresholds(entries, sport, asOf);
	if (resolved.thresholds.paceSeconds) {
		const entry = entries.find(
			(item) => resolved.sources.includes(item.id) && item.paceSeconds !== null
		);
		const source = entry?.paceOrigin === 'estimate' ? 'estimated' : 'entered';
		return { seconds: resolved.thresholds.paceSeconds, source };
	}
	let newest: RecordingSummary | null = null;
	for (const recording of recordings)
		if (
			(recording.thresholds?.paceSeconds ?? 0) > 0 &&
			recording.recordedAt! <= asOf &&
			(!newest || recording.recordedAt! > newest.recordedAt!)
		)
			newest = recording;
	const seconds = newest?.thresholds?.paceSeconds ?? null;
	return { seconds, source: seconds === null ? null : 'session' };
}

/** Weekly average over the four-week window; no measurements means unknown, not zero. */
function sumPerWeek(values: readonly number[]): number | null {
	return values.length
		? Math.round(values.reduce((sum, value) => sum + value, 0) / (WINDOW_DAYS / 7))
		: null;
}

/** Allow sparse legacy rows but block invalid magnitudes before they affect a plan. */
function validMeasurements(recording: RecordingSummary) {
	return (
		Number.isFinite(recording.durationMinutes ?? 0) &&
		(recording.durationMinutes ?? 0) >= 0 &&
		Number.isFinite(recording.tss ?? 0) &&
		(recording.tss ?? 0) >= 0 &&
		Number.isFinite(recording.thresholds?.ftp ?? 0) &&
		(recording.thresholds?.ftp ?? 0) >= 0
	);
}

/** Deterministic order across calls, independent of storage iteration order. */
function bySportThenMethod(a: CoachingPlanningHistoryDto, b: CoachingPlanningHistoryDto): number {
	const key = (entry: CoachingPlanningHistoryDto) =>
		`${entry.sport ?? defaultSport}:${entry.loadMethod ?? ''}`;
	return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
}

/** Retain the storage failure's explanation even for non-Error rejections. */
function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
