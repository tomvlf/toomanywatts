// SPDX-License-Identifier: Apache-2.0
import type { Phase, Plan } from '../../domain/model';
import { daysUntil } from './coach-summary';

/**
 * The season drawn as a climb: one stretch per plan week, its height the week's scheduled
 * minutes, its colour how much that week rises above the last full-load week. Easier weeks
 * (recovery, taper, or any week below the reference) are descents. A display read model only:
 * no planning rule reads it, and it claims nothing about safe progression.
 */

/** Climb grade band, matching the `--color-grade-N` tokens the climb pages use. */
export type ClimbGrade = 1 | 2 | 3 | 4 | 5 | 6;

export type ClimbWeek = Readonly<{
	/** 1-based week number from the plan start. */
	number: number;
	startDate: string;
	endDate: string;
	phase: Phase;
	/** Minutes of whole workouts scheduled in the week. */
	minutes: number;
	/**
	 * Percent change against the last full-load week before it; null for the first week,
	 * or when no earlier week scheduled anything to compare with.
	 */
	rampPercent: number | null;
	/** A recovery or taper week, or one scheduled below the reference week. */
	easier: boolean;
	grade: ClimbGrade;
}>;

/**
 * Upper bounds of grades 2 to 5. A steady week is green: holding the load is the plan
 * working. 2.5% and 5% are the planner's own weekly ramp ceilings; 10% is a spike.
 */
const BANDS: readonly [number, ClimbGrade][] = [
	[0.5, 2],
	[2.5, 3],
	[5, 4],
	[10, 5]
];

/** The grade for a week's ramp. Easier weeks and weeks without a ramp are grade 1. */
export function climbGrade(rampPercent: number | null, easier: boolean): ClimbGrade {
	if (easier || rampPercent === null) return 1;
	for (const [below, grade] of BANDS) if (rampPercent < below) return grade;
	return 6;
}

type WeekInput = Readonly<{
	number: number;
	startDate: string;
	endDate: string;
	phase: Phase;
	minutes: number;
}>;

/**
 * Grade each week against the last full-load week, so the return to normal load after a
 * recovery week is not drawn as a spike, and a descent never becomes the new reference.
 */
export function climbWeeks(weeks: readonly WeekInput[]): ClimbWeek[] {
	let reference: number | null = null;
	return weeks.map((week) => {
		const lighter = week.phase === 'recovery' || week.phase === 'taper';
		const rampPercent =
			reference === null || reference <= 0
				? null
				: Math.round(((week.minutes - reference) / reference) * 1000) / 10;
		const easier = lighter || (rampPercent !== null && rampPercent < 0);
		if (!easier && week.minutes > 0) reference = week.minutes;
		return { ...week, rampPercent, easier, grade: climbGrade(rampPercent, easier) };
	});
}

export type SeasonClimbDto = Readonly<{
	goal: Plan['goal'];
	weeks: readonly ClimbWeek[];
	/** Index into `weeks` of the week holding `today`; null before the start or after the end. */
	current: number | null;
	/** Whole UTC days to the goal; negative once it has passed. */
	daysToGoal: number;
	/** Whole UTC days until the first week starts; zero once it has. */
	daysToStart: number;
}>;

/** The saved plan as a climb, with today's position on it. Dates are UTC calendar days. */
export function seasonClimb(plan: Plan, today: string): SeasonClimbDto {
	const weeks = climbWeeks(
		plan.weeks.map((week, index) => ({
			number: index + 1,
			startDate: week.startDate,
			endDate: week.endDate,
			phase: week.phase,
			minutes: week.scheduledMinutes
		}))
	);
	const found = weeks.findIndex((week) => week.startDate <= today && today <= week.endDate);
	const first = weeks[0];
	return {
		goal: plan.goal,
		weeks,
		current: found < 0 ? null : found,
		daysToGoal: daysUntil(plan.goal.date, today),
		daysToStart: first ? Math.max(0, daysUntil(first.startDate, today)) : 0
	};
}
