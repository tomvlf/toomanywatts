// SPDX-License-Identifier: Apache-2.0

/**
 * Goal season planner (GB 4.1).
 *
 * Orchestrates goal-based plan generation: expands selected weekdays into
 * slots, computes the trajectory, prescribes sessions per week, and matches
 * whole catalog workouts. Never cuts or invents workouts; no fitting workout
 * means the slot stays empty with an audit rule.
 *
 * Pure function: deterministic, no I/O, no clock reads. The caller supplies
 * all inputs including the workout catalog.
 */

import type {
	CapacityVector,
	GoalAvailableDay,
	GoalPlannedSession,
	GoalRequirements,
	AppliedRule
} from '../goal-model';
import type { GoalWorkoutReference } from '../goal-ports';
import { sportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { expandGoalSlots, groupSlotsByWeek } from './goal-slots';
import { computeTrajectory, type TrajectoryWeekTarget } from './goal-trajectory';
import { goalGrowth } from './goal-growth';
import { continuedCapacity, type GoalProgress } from './goal-progress';
import { prescribeWeek, type GoalPrescription } from './goal-session-prescription';
import {
	goalSeason,
	normalWeekTarget,
	planGoalTaper,
	taperTargets,
	touchesTaper
} from './goal-taper';
import type { Phase } from '../model';
import { phaseOnDate, type PhaseSeason } from './phase-policy';
import { emphasisRank } from './workout-choice';
import { addDaysToCalendarDay, calendarDayDiff } from '$lib/shared-kernel/calendar-core';

/** Workouts this close to the prescribed duration, as a share of it, fit equally well. */
const EQUAL_FIT = 0.1;
/** Ranks after every emphasis a phase names. */
const LAST = 99;

/** Result of goal plan generation. */
export type GoalPlanResult = Readonly<{
	/** Prescribed sessions with matched workout IDs. */
	sessions: readonly GoalPlannedSession[];
	/** Slots that received no fitting workout, with the audit rule. */
	emptySlots: readonly { date: string; rule: AppliedRule }[];
	/** Weekly targets from the plan week that contains the start day. */
	weeklyTargets: readonly TrajectoryWeekTarget[];
	/** All applied rules across the plan. */
	appliedRules: readonly AppliedRule[];
}>;

/** Input for goal plan generation. */
export type GoalPlanInput = Readonly<{
	/** What the goal asks. */
	goal: GoalRequirements;
	/** The days the athlete can train. */
	days: readonly GoalAvailableDay[];
	/** The first day to plan. */
	startDay: string;
	/** The day of the goal. */
	goalDay: string;
	/** The time zone the days belong to. */
	timeZone: string;
	/** What the athlete has shown. */
	demonstrated: CapacityVector;
	/** What the event asks. */
	required: CapacityVector;
	/** The workouts to choose from. */
	workouts: readonly GoalWorkoutReference[];
	/** Event length in consecutive days from the chosen template; defaults to 1 (single-day). */
	stages?: number;
	/**
	 * The saved plan's season when only its remaining days are planned again. Weeks,
	 * session roles and the taper follow this season, so replanning halfway a week does
	 * not turn its remaining days into a new week; defaults to a new plan from startDay
	 * to goalDay.
	 */
	season?: PhaseSeason;
	/** With a season: how far the athlete followed it, so the plan continues its own line. */
	progress?: GoalProgress;
	/** Whether a saved plan already had its swim test done; the test is then not planned again. */
	swimTested?: boolean;
}>;

/**
 * Generate a goal-based plan. Deterministic: same input produces same output.
 * Invalid input (calendar days, timezone, selected weekdays) is reported as
 * an err Result, never thrown.
 *
 * Steps:
 * 1. Expand selected weekdays into dated slots (local timezone), from the start of the
 *    plan week that contains startDay.
 * 2. Compute weekly trajectory targets from demonstrated (or, replanning, from the plan's own
 *    line as far as it was followed) to required, then reduce
 *    the weeks that touch the taper to their share of the last normal week.
 * 3. Prescribe a role, duration and intensity per slot of the whole week, and keep the
 *    slots from startDay on; taper days are shorter and easy except for one hard session.
 * 4. Match whole catalog workouts by sport, duration and intensity.
 * 5. Report empty slots and gaps instead of hiding them.
 */
export function generateGoalPlan(input: GoalPlanInput): Result<GoalPlanResult> {
	const {
		goal,
		days,
		startDay,
		goalDay,
		timeZone,
		demonstrated,
		required,
		workouts,
		stages = 1
	} = input;

	// Step 1: expand slots.
	const requested = expandGoalSlots(days, startDay, goalDay, timeZone);
	if (!requested.ok) return err(requested.error);
	const season = input.season ?? goalSeason(startDay, goalDay);
	const firstDay = startDay > season.startDate ? startDay : season.startDate;
	const elapsed = Math.floor(calendarDayDiff(season.startDate, firstDay) / 7);
	const weekStart = addDaysToCalendarDay(season.startDate, elapsed * 7);
	const slotsResult = expandGoalSlots(days, weekStart, goalDay, timeZone);
	if (!slotsResult.ok) return err(slotsResult.error);
	const weeks = groupSlotsByWeek(slotsResult.value, weekStart);

	// Step 2: compute trajectory.
	const taperResult = planGoalTaper(days, season, timeZone);
	if (!taperResult.ok) return err(taperResult.error);
	const taper = taperResult.value;
	const allRules: AppliedRule[] = [];
	let level = demonstrated;
	if (input.progress) {
		const { start, followed } = input.progress;
		const line = computeTrajectory(start, required, season.startDate, goalDay, timeZone);
		if (!line.ok) return err(line.error);
		// Taper weeks keep the last normal week's level; the line does not climb through them.
		const normal = line.value.findLastIndex((week) => !touchesTaper(taper, week.weekStart));
		const index = Math.max(0, Math.min(elapsed, normal));
		level = continuedCapacity(demonstrated, line.value[index]!.target, followed);
		allRules.push({
			id: 'goal-trajectory-continued',
			explanation: `Week ${elapsed + 1} continues at ${level.weeklyMinutes ?? 0} min: ${Math.round(followed * 100)}% of the minutes asked in the last 56 days were done, between the measured ${demonstrated.weeklyMinutes ?? 0} min a week and the plan's own ${line.value[index]!.target.weeklyMinutes ?? 0} min.`
		});
	}
	const trajectoryResult = computeTrajectory(level, required, weekStart, goalDay, timeZone);
	if (!trajectoryResult.ok) return err(trajectoryResult.error);
	const trajectory = trajectoryResult.value;
	const weeklyTargets = taperTargets(trajectory, taper);
	const normalWeek = normalWeekTarget(trajectory, taper);
	const slotsPerWeek = new Set(days.map((day) => day.weekday)).size;
	/** The two numbers of a week that growth is measured by. */
	const growthWeek = (target: CapacityVector) => ({
		minutes: target.weeklyMinutes,
		longest: target.longestSessionMinutes
	});
	const growth = goalGrowth(
		growthWeek(level),
		weeklyTargets.map((week) => growthWeek(week.target))
	);
	if (growth) allRules.push(growth);

	// Step 3+4: prescribe and match per week.
	const sessions: GoalPlannedSession[] = [];
	const emptySlots: { date: string; rule: AppliedRule }[] = [];
	let tested = input.swimTested ?? false;

	for (let weekIndex = 0; weekIndex < weeks.length; weekIndex++) {
		const weekSlots = weeks[weekIndex]!;
		const week = trajectory[weekIndex] ?? trajectory[trajectory.length - 1]!;
		// The taper shortens its own days; the other days of that week stay normal.
		const sizing = touchesTaper(taper, week.weekStart) ? { ...week, target: normalWeek } : week;

		const prescriptions = prescribeWeek(
			weekSlots,
			sizing,
			demonstrated,
			stages,
			slotsPerWeek,
			taper
		);

		for (const [index, prescription] of prescriptions.entries()) {
			if (prescription.slot.date < firstDay) continue;
			allRules.push(...prescription.appliedRules);

			const slotSport = sportId(prescription.slot.sport ?? goal.sport);
			// The catalog offers the swim test only while the swimmer's threshold is unknown. It
			// takes the first swim with room for it, but never one of the last weeks.
			const cssTest =
				tested || touchesTaper(taper, week.weekStart)
					? undefined
					: workouts.find(
							(workout) =>
								workout.planningSlot === 'css-test' &&
								sportId(workout.sport) === slotSport &&
								workout.minutes <= prescription.minutes
						);
			const workout =
				cssTest ??
				matchWorkout(
					prescription,
					goal,
					workouts,
					phaseOnDate(season, prescription.slot.date),
					elapsed + weekIndex + index
				);
			const appliedRules = cssTest
				? [
						...prescription.appliedRules,
						{
							id: 'css-test',
							explanation: `No CSS is known: this 400 m + 200 m test establishes it; the ${cssTest.minutes}-minute slot is a planning choice, not an estimated swim duration.`
						}
					]
				: prescription.appliedRules;
			if (cssTest) {
				tested = true;
				allRules.push(appliedRules[appliedRules.length - 1]!);
			}
			if (workout) {
				sessions.push({
					id: `${season.startDate}-${prescription.slot.date}-${prescription.role}`,
					date: prescription.slot.date,
					sport: slotSport,
					role: prescription.role,
					workoutId: workout.id,
					minutes: workout.minutes,
					intensity: workout.intensity,
					estimatedTss: cssTest ? null : workout.estimatedTss,
					...(workout.loadMethod && !cssTest ? { loadMethod: workout.loadMethod } : {}),
					appliedRules
				});
			} else {
				emptySlots.push({
					date: prescription.slot.date,
					rule: {
						id: 'no-fitting-workout',
						explanation: `No catalog workout fits the ${prescription.role} prescription (${prescription.minutes} min, ${prescription.intensity}) for ${prescription.slot.date}. The slot stays empty rather than cutting or inventing a workout.`
					}
				});
				allRules.push({
					id: 'no-fitting-workout',
					explanation: `No fitting workout for ${prescription.role} on ${prescription.slot.date}.`
				});
			}
		}
	}

	// Report calendar gap when too few days are selected for the required volume.
	const totalDays = calendarDayDiff(startDay, goalDay);
	const totalWeeks = Math.ceil(totalDays / 7);
	const weeklyVolume = required.weeklyMinutes ?? 0;
	const maxVolume = days.length * 180 * totalWeeks; // rough ceiling: 3h per selected day
	if (weeklyVolume > 0 && days.length > 0 && weeklyVolume * totalWeeks > maxVolume) {
		allRules.push({
			id: 'goal-calendar-gap',
			explanation: `Calendar gap: ${days.length} selected weekdays cannot reach the required ${weeklyVolume} min/week. Consider selecting more days.`
		});
	}

	return ok({
		sessions,
		emptySlots,
		weeklyTargets,
		appliedRules: allRules
	});
}

/**
 * Match a whole catalog workout to a prescription.
 * Filters by sport, intensity and duration; a test is never scheduled as training. Workouts
 * within `EQUAL_FIT` of the prescribed duration fit equally well, so the phase's emphasis
 * decides, and `turn` moves on to the next of them. The turn follows the calendar, so planning
 * the remaining days again keeps the same workouts.
 * Never cuts a workout to fit; the whole workout must fit the prescription.
 * Returns null when no honest match exists.
 */
function matchWorkout(
	prescription: GoalPrescription,
	goal: GoalRequirements,
	workouts: readonly GoalWorkoutReference[],
	phase: Phase,
	turn: number
): GoalWorkoutReference | null {
	// Catalog rows keep legacy sport spellings ('Ride'/'Run'); compare canonical IDs,
	// like the legacy season planner does.
	const sport = sportId(prescription.slot.sport ?? goal.sport);

	// Filter by sport and intensity.
	const candidates = workouts.filter(
		(w) =>
			!w.planningSlot &&
			sportId(w.sport) === sport &&
			w.intensity === prescription.intensity &&
			w.emphasis !== 'test'
	);

	if (candidates.length === 0) return null;

	// Prefer workouts within ±30% of the prescribed duration.
	const tolerance = Math.max(15, prescription.minutes * 0.3);
	const fitting = candidates.filter((w) => Math.abs(w.minutes - prescription.minutes) <= tolerance);

	if (fitting.length === 0) {
		// No workout within tolerance — check scalable variants.
		for (const w of candidates) {
			if (w.scalableMinutes) {
				const variant = w.scalableMinutes.find(
					(m) => Math.abs(m - prescription.minutes) <= tolerance
				);
				if (variant !== undefined) {
					// The load of a longer or shorter variant scales with its minutes.
					const estimatedTss =
						w.estimatedTss === null ? null : Math.round((w.estimatedTss * variant) / w.minutes);
					return { ...w, minutes: variant, estimatedTss };
				}
			}
		}
		return null;
	}

	// A workout without calibration has no emphasis to choose by: only its duration counts.
	const distance = (w: GoalWorkoutReference) => {
		const off = Math.abs(w.minutes - prescription.minutes);
		return w.emphasis && off <= prescription.minutes * EQUAL_FIT ? 0 : off;
	};
	/** How well a workout suits this part of the plan; lower is better. */
	const rank = (w: GoalWorkoutReference) => {
		if (!w.emphasis) return 0;
		// The hard session is there for the intensity: an endurance ride with a few surges comes last.
		const mild = w.emphasis === 'endurance' || w.emphasis === 'recovery';
		if (w.intensity === 'easy') return emphasisRank(phase, w.emphasis);
		// A recovery week keeps its hard session, but not the hardest kind.
		return mild ? LAST : emphasisRank(phase === 'recovery' ? 'base' : phase, w.emphasis);
	};
	const ranked = [...fitting].sort(
		(a, b) => distance(a) - distance(b) || rank(a) - rank(b) || (a.id < b.id ? -1 : 1)
	);
	const best = ranked[0]!;
	const equal = ranked.filter((w) => distance(w) === distance(best) && rank(w) === rank(best));
	// Without an emphasis the first ID keeps the choice; there is nothing to vary between.
	return best.emphasis ? equal[turn % equal.length]! : best;
}
