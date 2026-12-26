// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out from which level a season goes on.
 */

import { total } from '$lib/shared-kernel/arrays';
import { sportId, type LoadStrategy } from '$lib/shared-kernel/sports';
import type { Plan, PlannedSession, PlanningEvidence, PlanWeek, WorkoutReference } from '../model';
import { addDays, daysBetween } from './dates';
import { comparable, plannedLoad } from './sport-load';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** One scheduled sport with the history the plan is allowed to use for it. */
export type SportProfile = Readonly<{
	/** The unique name of the sport. */
	sport: string;
	/** Its name on screen. */
	label: string;
	/** Its history; missing when there is none. */
	evidence: PlanningEvidence | undefined;
	/** Whether its thresholds are known, so its load can be trusted. */
	calibrated: boolean;
	/** How its load is measured. */
	loadMethod: LoadStrategy;
}>;

/** Sessions that happened or may still happen; missed and withheld work never counts. */
export const counts = (session: PlannedSession): boolean =>
	session.status !== 'missed' && session.status !== 'withheld';

/**
 * Weekly minutes a replanned sport never starts below. A ramp from near-zero does not reach
 * useful volume in reasonable time, and a plan that shrank during a break would stay small
 * after it. The floor is the conservative starting ceiling of 90 minutes, or the plan's own
 * first week when that was less, but at least 30. Below 30 measured minutes the sport counts as
 * starting again.
 */
export const MIN_STARTING_MINUTES = 30;
/** A sport that starts again never starts above this, in minutes a week. */
export const RESTART_CEILING_MINUTES = 90;
/** The planning history window: a 28-day total is four weekly averages. */
const WINDOW_DAYS = 28;

/** The level a replanned season grows from. */
export type SeasonStart = Readonly<{
	/** Minutes a week. */
	minutes: number;
	/** Weekly load per sport; null where neither the history nor the plan knows it. */
	tss: ReadonlyMap<string, number | null>;
	/** Sports without real recent volume, which start again from a floor. */
	restarting: readonly string[];
	/** Lowest share of the asked minutes any sport did in the last 28 days. */
	followed: number;
}>;

/**
 * How much of the asked training a sport did, in measured minutes. Its 28-day average trails a
 * plan that builds and dips after a recovery week, so it is compared with what the same 28 days
 * asked: the plan's own sessions, and the first week's level for days before the plan. A
 * session still open on the last day is not asked yet.
 */
function followedShare(plan: Plan, { sport, evidence }: SportProfile): number {
	const through = evidence!.asOf!;
	const from = addDays(through, 1 - WINDOW_DAYS);
	/** The sessions of a week in this sport. */
	const own = (week: PlanWeek | undefined) =>
		(week?.sessions ?? []).filter((session) => sportId(session.sport) === sport);
	const asked = plan.weeks
		.flatMap(own)
		.filter(
			(session) =>
				session.date >= from &&
				session.status !== 'withheld' &&
				(session.date < through || (session.date === through && session.status === 'completed'))
		);
	const daysBefore = Math.max(0, Math.min(WINDOW_DAYS, daysBetween(from, plan.startDate)));
	const expected =
		total(asked.map((session) => session.minutes)) +
		(total(own(plan.weeks[0]).map((session) => session.minutes)) / 7) * daysBefore;
	const done = (evidence!.recentWeeklyMinutes! / 7) * WINDOW_DAYS;
	return expected > 0 ? Math.min(1, done / expected) : 1;
}

/** The measured value plus the earned share of the way up to the plan's own; never below it. */
const between = (measured: number, planned: number, followed: number): number =>
	planned > measured ? measured + (planned - measured) * followed : measured;

/**
 * The level replanning continues from, per sport, so one sport's break does not mask another
 * sport's active training. Planning on from the measured average alone would shrink the plan of
 * an athlete who does everything it asks. So the average is the floor, and the share of the
 * asked minutes that was done decides how far the level rises to the last finished normal week.
 * That week does not change while its successor is replanned, so repeated replans cannot
 * compound. Training more than asked raises the average itself.
 */
export function seasonStart(
	profiles: readonly SportProfile[],
	workouts: readonly WorkoutReference[],
	saved: Plan,
	from: string
): SeasonStart {
	const normal = saved.weeks.findLast(
		(week) => week.endDate < from && week.phase !== 'recovery' && week.phase !== 'taper'
	);
	const done = normal?.sessions.filter(counts) ?? [];
	const tss = new Map<string, number | null>();
	const restarting: string[] = [];
	const shares: number[] = [];
	let minutes = 0;
	for (const profile of profiles) {
		const { sport, evidence } = profile;
		const measured = evidence!.recentWeeklyMinutes!;
		const measuredTss = evidence!.recentWeeklyTss;
		const share = followedShare(saved, profile);
		shares.push(share);
		if (measured < MIN_STARTING_MINUTES) restarting.push(sport);
		const planned = done.filter((session) => sportId(session.sport) === sport);
		const level = between(measured, total(planned.map((session) => session.minutes)), share);
		const first = total(
			saved.weeks[0]!.sessions.filter((session) => sportId(session.sport) === sport).map(
				(session) => session.minutes
			)
		);
		const floor =
			measured <= 0
				? RESTART_CEILING_MINUTES
				: Math.max(MIN_STARTING_MINUTES, Math.min(RESTART_CEILING_MINUTES, first));
		minutes += Math.max(level, floor);
		// Loads compare only within one method; the week's own ceiling still holds.
		const load = normal?.sportLoads?.find(
			(item) => item.sport === sport && comparable(item, profile)
		);
		const scheduled = load?.targetTss != null ? plannedLoad(profile, planned) : null;
		const step = Math.min(
			...workouts.flatMap((workout) =>
				sportId(workout.sport) === sport && comparable(profile, workout)
					? (workout.estimatedTss ?? [])
					: []
			)
		);
		const levelTss =
			measuredTss === null || scheduled === null || !Number.isFinite(step)
				? measuredTss
				: between(measuredTss, Math.min(load!.targetTss!, scheduled + step), share);
		// Minutes lifted to the floor bring their load along at the same intensity.
		const lifted = level > 0 ? Math.max(1, floor / level) : 1;
		tss.set(sport, levelTss === null ? null : levelTss * lifted);
	}
	const followed = Math.min(...shares);
	// Whole workouts rarely fill a week's target. Keep one workout step of that room, as the
	// first plan does, so coarse workout sizes cannot stop the build.
	const scheduled = total(done.map((session) => session.minutes));
	const room = Math.min(
		Math.max(0, (normal?.targetMinutes ?? 0) - scheduled),
		...workouts.map((workout) => workout.minutes)
	);
	const below = Math.min(room, Math.max(0, scheduled + room - minutes));
	return {
		minutes: Math.floor(minutes + below * followed),
		tss,
		restarting,
		followed
	};
}
