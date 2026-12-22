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
import { expandGoalSlots, groupSlotsByWeek } from './goal-slots';
import { computeTrajectory, type TrajectoryWeekTarget } from './goal-trajectory';
import { prescribeWeek, type GoalPrescription } from './goal-session-prescription';
import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';

/** Result of goal plan generation. */
export type GoalPlanResult = Readonly<{
	/** Prescribed sessions with matched workout IDs. */
	sessions: readonly GoalPlannedSession[];
	/** Slots that received no fitting workout, with the audit rule. */
	emptySlots: readonly { date: string; rule: AppliedRule }[];
	/** Weekly targets used for generation. */
	weeklyTargets: readonly TrajectoryWeekTarget[];
	/** All applied rules across the plan. */
	appliedRules: readonly AppliedRule[];
}>;

/** Input for goal plan generation. */
export type GoalPlanInput = Readonly<{
	goal: GoalRequirements;
	days: readonly GoalAvailableDay[];
	startDay: string;
	goalDay: string;
	timeZone: string;
	demonstrated: CapacityVector;
	required: CapacityVector;
	workouts: readonly GoalWorkoutReference[];
	/** Event length in consecutive days from the chosen template; defaults to 1 (single-day). */
	stages?: number;
}>;

/**
 * Generate a goal-based plan. Deterministic: same input produces same output.
 *
 * Steps:
 * 1. Expand selected weekdays into dated slots (local timezone).
 * 2. Compute weekly trajectory targets from demonstrated to required.
 * 3. Prescribe a role, duration and intensity per slot.
 * 4. Match whole catalog workouts by sport, duration and intensity.
 * 5. Report empty slots and gaps instead of hiding them.
 */
export function generateGoalPlan(input: GoalPlanInput): GoalPlanResult {
	const { goal, days, startDay, goalDay, timeZone, demonstrated, required, workouts, stages = 1 } = input;

	// Step 1: expand slots.
	const slots = expandGoalSlots(days, startDay, goalDay, timeZone);
	const weeks = groupSlotsByWeek(slots, startDay, timeZone);

	// Step 2: compute trajectory.
	const weeklyTargets = computeTrajectory(demonstrated, required, startDay, goalDay, timeZone);

	// Step 3+4: prescribe and match per week.
	const sessions: GoalPlannedSession[] = [];
	const emptySlots: { date: string; rule: AppliedRule }[] = [];
	const allRules: AppliedRule[] = [];

	for (let weekIndex = 0; weekIndex < weeks.length; weekIndex++) {
		const weekSlots = weeks[weekIndex]!;
		const weekTarget = weeklyTargets[weekIndex] ?? weeklyTargets[weeklyTargets.length - 1]!;

		const prescriptions = prescribeWeek(weekSlots, weekTarget, demonstrated, stages);

		for (const prescription of prescriptions) {
			allRules.push(...prescription.appliedRules);

			const workout = matchWorkout(prescription, goal, workouts);
			if (workout) {
				sessions.push({
					id: `${startDay}-${prescription.slot.date}-${prescription.role}`,
					date: prescription.slot.date,
					sport: sportId(prescription.slot.sport ?? goal.sport),
					role: prescription.role,
					workoutId: workout.id,
					minutes: workout.minutes,
					intensity: workout.intensity,
					estimatedTss: workout.estimatedTss,
					appliedRules: prescription.appliedRules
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
	const totalDays = calendarDayDiff(startDay, goalDay, timeZone);
	const totalWeeks = Math.ceil(totalDays / 7);
	const weeklyVolume = required.weeklyMinutes ?? 0;
	const maxVolume = days.length * 180 * totalWeeks; // rough ceiling: 3h per selected day
	if (weeklyVolume > 0 && days.length > 0 && weeklyVolume * totalWeeks > maxVolume) {
		allRules.push({
			id: 'goal-assessment',
			explanation: `Calendar gap: ${days.length} selected weekdays cannot reach the required ${weeklyVolume} min/week. Consider selecting more days.`
		});
	}

	// Report a specificity gap when the goal demands goal-specific training but no
	// catalog workout honestly covers it; indoor or unlabelled workouts never count.
	const specificityGap = specificityGapRule(goal, required, workouts);
	if (specificityGap) allRules.push(specificityGap);

	return {
		sessions,
		emptySlots,
		weeklyTargets,
		appliedRules: allRules
	};
}

/**
 * Match a whole catalog workout to a prescription.
 * Filters by sport, intensity, and closest duration fit.
 * Never cuts a workout to fit; the whole workout must fit the prescription.
 * Returns null when no honest match exists.
 */
function matchWorkout(
	prescription: GoalPrescription,
	goal: GoalRequirements,
	workouts: readonly GoalWorkoutReference[]
): GoalWorkoutReference | null {
	// Catalog rows keep legacy sport spellings ('Ride'/'Run'); compare canonical IDs,
	// like the legacy season planner does.
	const sport = sportId(prescription.slot.sport ?? goal.sport);

	// Filter by sport and intensity.
	const candidates = workouts.filter(
		(w) => sportId(w.sport) === sport && w.intensity === prescription.intensity
	);

	if (candidates.length === 0) return null;

	// Prefer workouts within ±30% of the prescribed duration.
	const tolerance = Math.max(15, prescription.minutes * 0.3);
	const fitting = candidates.filter(
		(w) => Math.abs(w.minutes - prescription.minutes) <= tolerance
	);

	if (fitting.length === 0) {
		// No workout within tolerance — check scalable variants.
		for (const w of candidates) {
			if (w.scalableMinutes) {
				const variant = w.scalableMinutes.find(
					(m) => Math.abs(m - prescription.minutes) <= tolerance
				);
				if (variant !== undefined) {
					return { ...w, minutes: variant };
				}
			}
		}
		return null;
	}

	// Rank by: closest duration, then specificity match, then stable ID.
	const ranked = [...fitting].sort((a, b) => {
		const durA = Math.abs(a.minutes - prescription.minutes);
		const durB = Math.abs(b.minutes - prescription.minutes);
		if (durA !== durB) return durA - durB;
		// Prefer workouts matching the goal's surface/terrain.
		const specA = specificityScore(a, goal);
		const specB = specificityScore(b, goal);
		if (specA !== specB) return specB - specA;
		return a.id.localeCompare(b.id);
	});

	return ranked[0]!;
}

/** Score a workout's specificity match against the goal (higher = better). */
function specificityScore(workout: GoalWorkoutReference, goal: GoalRequirements): number {
	let score = 0;
	if (goal.surface && workout.surface === goal.surface) score += 2;
	if (goal.terrain && workout.terrain === goal.terrain) score += 2;
	if (goal.targetElevationM && workout.elevationM !== null) {
		// Prefer workouts with elevation close to the goal target.
		score += Math.max(0, 1 - Math.abs(workout.elevationM - goal.targetElevationM) / goal.targetElevationM);
	}
	return score;
}

/**
 * Report a specificity-gap when the goal demands goal-specific training (explicit
 * surface/terrain/elevation requirements or required goal-specific minutes) but no
 * catalog workout for the goal sport carries authored metadata that honestly covers
 * every demanded dimension. Coverage reuses the ranking comparisons — exact surface
 * and terrain matches, elevation inside the band the specificity score rewards — so
 * no new thresholds are invented. Indoor %FTP or unlabelled workouts never count as
 * goal-specific. Returns null when the goal demands no specificity or an honest
 * variant exists.
 */
function specificityGapRule(
	goal: GoalRequirements,
	required: CapacityVector,
	workouts: readonly GoalWorkoutReference[]
): AppliedRule | null {
	const demandsSpecificity =
		goal.surface !== null ||
		goal.terrain !== null ||
		goal.targetElevationM !== null ||
		(required.goalSpecificMinutes ?? 0) > 0;
	if (!demandsSpecificity) return null;

	const sport = sportId(goal.sport);
	const covers = (workout: GoalWorkoutReference): boolean => {
		if (sportId(workout.sport) !== sport) return false;
		if (goal.surface !== null && workout.surface !== goal.surface) return false;
		if (goal.terrain !== null && workout.terrain !== goal.terrain) return false;
		if (goal.targetElevationM !== null) {
			if (workout.elevationM === null) return false;
			// Same band as the specificity score's positive elevation term.
			if (Math.abs(workout.elevationM - goal.targetElevationM) >= goal.targetElevationM)
				return false;
		}
		// Without explicit dimensions, any authored specificity metadata counts.
		if (goal.surface === null && goal.terrain === null && goal.targetElevationM === null) {
			return (
				workout.surface !== null || workout.terrain !== null || workout.elevationM !== null
			);
		}
		return true;
	};
	if (workouts.some(covers)) return null;

	return {
		id: 'specificity-gap',
		explanation: `No catalog workout for ${sport} carries authored surface/terrain/elevation metadata that honestly covers this goal's specificity. Goal-specific sessions are never inferred from indoor or unlabelled workouts.`
	};
}
