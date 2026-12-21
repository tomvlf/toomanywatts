// SPDX-License-Identifier: Apache-2.0
import { defaultSport, getSport, sportId, type LoadStrategy, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { epochToCalendarDay, calendarDayToEpoch, addDaysToCalendarDay, isValidCalendarDay } from '$lib/shared-kernel/calendar-core';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../../domain/model';

/**
 * Public query behind Coaching's GoalHistoryReader ACL (GB 2.1).
 * Rolling 56-local-day window ending at the assessment day. Separate from the
 * 28-day CoachingPlanningHistory query used by legacy planning.
 *
 * Simulated and undated activities never contribute. Missing values stay null;
 * unknown durations are not zero-filled. Aggregates are per sport and load
 * method — incompatible load systems are never combined.
 */

/** Rolling window for goal assessment, in local calendar days (GB 0.1). */
const GOAL_HISTORY_DAYS = 56;
const DAY_MS = 86_400_000;

/** One sport's aggregated history over the 56-day window. Matches the Coaching port contract. */
export type GoalHistoryDto = Readonly<{
	sport: string;
	loadMethod: LoadStrategy;
	/** Weeks with at least one activity in the window. */
	activeWeeks: number;
	weeklyMinutes: number | null;
	weeklyTss: number | null;
	longestSessionMinutes: number | null;
	/** Longest session matching goal surface/terrain specificity; null when not assessable. */
	goalSpecificMinutes: number | null;
	elevationM: number | null;
	intensityMinutes: number | null;
}>;

export type ReadGoalHistory = (
	timeZone: string,
	asOfDay: string
) => Promise<Result<readonly GoalHistoryDto[]>>;

/**
 * Project each recorded sport's 56-day history for goal assessment.
 * The window ends at the assessment day in the athlete's local timezone.
 * Days without activity count as rest (zero minutes), lowering weekly averages.
 */
export const readGoalHistory =
	(
		repository: RecordingRepository,
		clock: ClockPort,
		registry?: SportRegistry
	): ReadGoalHistory =>
	async (timeZone: string, asOfDay: string) => {
		try {
			if (!isValidCalendarDay(asOfDay)) {
				return err(`Invalid assessment day: ${asOfDay}`);
			}
			const records = (await repository.list()).filter(dated);
			for (const recording of records) {
				if (!validMeasurements(recording)) {
					return err(`Recording ${recording.id} contains invalid goal-history measurements.`);
				}
			}

			// Window: 56 local calendar days ending at asOfDay (inclusive).
			const windowStartDay = addDaysToCalendarDay(asOfDay, -(GOAL_HISTORY_DAYS - 1), timeZone);
			const windowStartEpoch = calendarDayToEpoch(windowStartDay, timeZone);
			const windowEndEpoch = calendarDayToEpoch(addDaysToCalendarDay(asOfDay, 1, timeZone), timeZone) - 1;

			// Group recordings by sport, then by load method within the window.
			const sports = new Map<string, Recording[]>();
			for (const recording of records) {
				const recordedAt = recording.recordedAt!;
				if (recordedAt < windowStartEpoch || recordedAt > windowEndEpoch) continue;
				const sport = sportId(recording.sport);
				const group = sports.get(sport);
				if (group) group.push(recording);
				else sports.set(sport, [recording]);
			}

			const history: GoalHistoryDto[] = [];
			for (const [sport, sportRecords] of sports) {
				const descriptor = getSport(sport, registry);
				if (!descriptor.ok) return descriptor;

				const method = (recording: Recording): LoadStrategy =>
					recording.loadMethod ?? (descriptor.value.load === 'powerTSS' ? 'powerTSS' : 'none');

				// Group by load method within this sport.
				const byMethod = new Map<LoadStrategy, Recording[]>();
				for (const recording of sportRecords) {
					const m = method(recording);
					const group = byMethod.get(m);
					if (group) group.push(recording);
					else byMethod.set(m, [recording]);
				}

				for (const [loadMethod, methodRecords] of byMethod) {
					// Active weeks: distinct ISO weeks with at least one activity.
					const activeWeeks = countActiveWeeks(methodRecords, timeZone);

					// Weekly minutes: total duration / (56/7) = total / 8.
					const durations = methodRecords.flatMap((r) =>
						r.durationMinutes == null ? [] : [r.durationMinutes]
					);
					const weeklyMinutes = durations.length
						? Math.round(durations.reduce((s, v) => s + v, 0) / (GOAL_HISTORY_DAYS / 7))
						: null;

					// Weekly TSS: total TSS / 8, only for records with a TSS value.
					const tssValues = methodRecords.flatMap((r) => (r.tss == null ? [] : [r.tss]));
					const weeklyTss = tssValues.length
						? Math.round(tssValues.reduce((s, v) => s + v, 0) / (GOAL_HISTORY_DAYS / 7))
						: null;

					// Longest session in the window.
					const longestSessionMinutes = durations.length ? Math.max(...durations) : null;

					// Elevation: sum of elevationGainM from summaries, per week average.
					const elevations = methodRecords.flatMap((r) =>
						r.summary?.elevationGainM == null ? [] : [r.summary.elevationGainM]
					);
					const elevationM = elevations.length
						? Math.round(elevations.reduce((s, v) => s + v, 0) / (GOAL_HISTORY_DAYS / 7))
						: null;

					// Intensity minutes: time in Z4+ zones, per week average.
					const intensityValues = methodRecords.flatMap((r) =>
						r.z4plusMinutes == null ? [] : [r.z4plusMinutes]
					);
					const intensityMinutes = intensityValues.length
						? Math.round(intensityValues.reduce((s, v) => s + v, 0) / (GOAL_HISTORY_DAYS / 7))
						: null;

					// Goal-specific minutes: not assessable from history alone — the goal
					// requirements (surface/terrain) are needed. Left null; the Coaching
					// ACL or assessment service fills this when goal context is available.
					const goalSpecificMinutes: number | null = null;

					history.push({
						sport,
						loadMethod,
						activeWeeks,
						weeklyMinutes,
						weeklyTss,
						longestSessionMinutes,
						goalSpecificMinutes,
						elevationM,
						intensityMinutes
					});
				}
			}

			history.sort(bySportThenMethod);
			return ok(history);
		} catch (error) {
			return err(`Cannot read goal history from Analysis: ${describeError(error)}`);
		}
	};

/** Simulations and undated activities prove nothing about a dated training history. */
function dated(recording: Recording): boolean {
	return (
		!recording.simulated &&
		typeof recording.recordedAt === 'number' &&
		Number.isFinite(recording.recordedAt)
	);
}

/** Count distinct ISO weeks (year-week) with at least one activity, in local time. */
function countActiveWeeks(recordings: readonly Recording[], timeZone: string): number {
	const weeks = new Set<string>();
	for (const recording of recordings) {
		const day = epochToCalendarDay(recording.recordedAt!, timeZone);
		const date = new Date(`${day}T12:00:00Z`);
		// ISO week: year + week number.
		const year = date.getUTCFullYear();
		const week = getIsoWeek(date);
		weeks.add(`${year}-W${week}`);
	}
	return weeks.size;
}

/** ISO 8601 week number for a date. */
function getIsoWeek(date: Date): number {
	const target = new Date(date.getTime());
	target.setUTCDate(target.getUTCDate() + 4 - (target.getUTCDay() || 7));
	const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
	return Math.ceil(((target.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
}

/** Allow sparse legacy rows but block invalid magnitudes before they affect a plan. */
function validMeasurements(recording: Recording): boolean {
	return (
		Number.isFinite(recording.durationMinutes ?? 0) &&
		(recording.durationMinutes ?? 0) >= 0 &&
		Number.isFinite(recording.tss ?? 0) &&
		(recording.tss ?? 0) >= 0
	);
}

/** Deterministic order across calls, independent of storage iteration order. */
function bySportThenMethod(a: GoalHistoryDto, b: GoalHistoryDto): number {
	const key = (entry: GoalHistoryDto) => `${entry.sport ?? defaultSport}:${entry.loadMethod ?? ''}`;
	return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
}

/** Retain the storage failure's explanation even for non-Error rejections. */
function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
