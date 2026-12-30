// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks what the athlete asked for before a season is planned.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type { GeneratePlanInput, Plan, WorkoutReference } from '../model';
import { dateTimestamp, daysBetween } from './dates';
import { PERIODIZATION_TEMPLATES } from './phase-policy';
import { EMPHASES } from './workout-choice';

// Every rule and number here has its source and label in docs/coach-evidence.md.

// Weekly minutes: falling below the first value calls for an explanation;
// the second is a ceiling even if the calendar could hold more.
/** Weekly minute ranges per tier; both ends are ceilings and floors for honesty notes, not quotas. */
export const VOLUME_TIERS = { low: [240, 360], medium: [420, 600], high: [660, 900] } as const;
/**
 * Recalculate a saved plan starting on a UTC date after the clock date. Weeks
 * and sessions before it stay exactly as saved; the input must repeat the plan's
 * own goal, start, availability and choices, with current evidence.
 */
export type Continuation = Readonly<{ plan: Plan; from: string }>;

/** Require usable durations and FTP values wherever the caller supplies them. */
const positive = (value: number): boolean => Number.isFinite(value) && value > 0;
/** Distinguish absent history or estimated load from invalid or negative numbers. */
const measured = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);
/**
 * Check calendar, history and catalog invariants before allocating weeks.
 * Return the first input error or null. Unknown measurements are permitted;
 * the scheduling pass separately decides whether each sport has enough history.
 */
export function invalidSeasonInput(
	input: GeneratePlanInput,
	catalog: readonly WorkoutReference[],
	at: number,
	continuing = false
): string | null {
	if (!input.id.trim() || !input.goal.id.trim() || !input.goal.name.trim())
		return 'Plan and goal IDs and goal name are required.';
	if (dateTimestamp(input.startDate) === null || dateTimestamp(input.goal.date) === null)
		return 'Plan dates must be valid YYYY-MM-DD calendar dates.';
	const duration = daysBetween(input.startDate, input.goal.date);
	if (duration < 1 || duration > 366) return 'The goal must be 1 to 366 days after the plan start.';
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return 'The clock must supply a valid timestamp.';
	const today = new Date(at).toISOString().slice(0, 10);
	if (input.startDate < today && !continuing)
		return 'A new plan cannot start before the clock date (UTC).';
	if (
		(input.volumeTier !== undefined && !Object.hasOwn(VOLUME_TIERS, input.volumeTier)) ||
		!Object.hasOwn(PERIODIZATION_TEMPLATES, input.periodization) ||
		!['A', 'B', 'C'].includes(input.goal.priority)
	)
		return 'Unknown volume tier, periodization model or goal priority.';
	if (input.weeklyMinutes !== undefined && !positive(input.weeklyMinutes))
		return 'Weekly minutes must be positive and finite.';
	if (input.replaces !== undefined && (!input.replaces.trim() || input.replaces === input.id))
		return 'A replacement plan needs the ID of a different plan.';
	if (
		!input.availability.length ||
		input.availability.some(
			(day) =>
				!Number.isInteger(day.weekday) ||
				day.weekday < 0 ||
				day.weekday > 6 ||
				!positive(day.minutes)
		) ||
		new Set(input.availability.map((day) => day.weekday)).size !== input.availability.length
	)
		return 'Availability must contain unique weekdays (0-6) with positive, finite minutes.';
	if (input.availability.filter((day) => day.longest).length > 1)
		return 'Only one training day can be the longest.';
	// Legacy aliases and current sport IDs must not supply two competing baselines.
	const histories = [input.evidence, ...(input.sportEvidence ?? [])];
	if (new Set(histories.map((item) => sportId(item.sport))).size !== histories.length)
		return 'Provide one training history per sport.';
	for (const evidence of histories) {
		if (!['supported', 'limited', 'missing'].includes(evidence.sufficiency))
			return 'Evidence must declare its training-history sufficiency.';
		if (
			!measured(evidence.recentWeeklyMinutes) ||
			!measured(evidence.recentWeeklyTss) ||
			!measured(evidence.longestSessionMinutes) ||
			!measured(evidence.acuteTss ?? null) ||
			!measured(evidence.chronicTss ?? null) ||
			(evidence.ftpWatts !== null && !positive(evidence.ftpWatts))
		)
			return 'Evidence must use null for missing values and finite, non-negative measurements.';
		if (evidence.asOf !== null && (dateTimestamp(evidence.asOf) === null || evidence.asOf > today))
			return 'Evidence date must be valid and cannot be in the future.';
	}
	if (
		catalog.some(
			(workout) =>
				!workout.id.trim() ||
				!positive(workout.minutes) ||
				!['easy', 'hard'].includes(workout.intensity) ||
				!measured(workout.estimatedTss) ||
				(workout.emphasis != null && !EMPHASES.includes(workout.emphasis))
		) ||
		new Set(catalog.map((workout) => workout.id)).size !== catalog.length
	)
		return 'Workout references must have unique IDs, positive duration and valid intensity/load.';
	if (
		input.polarizationTargets !== undefined &&
		input.polarizationTargets !== null &&
		(!Number.isFinite(input.polarizationTargets.z1z2Percent) ||
			!Number.isFinite(input.polarizationTargets.z4plusPercent) ||
			input.polarizationTargets.z1z2Percent < 0 ||
			input.polarizationTargets.z4plusPercent < 0 ||
			input.polarizationTargets.z1z2Percent > 100 ||
			input.polarizationTargets.z4plusPercent > 100 ||
			input.polarizationTargets.z1z2Percent + input.polarizationTargets.z4plusPercent > 100)
	)
		return 'Polarization targets must be finite percentages totaling no more than 100%.';
	return null;
}

/** Why a saved plan cannot be recalculated from this date, or null. */
export function invalidContinuation(
	input: GeneratePlanInput,
	{ plan: saved, from }: Continuation,
	today: string
): string | null {
	if (dateTimestamp(from) === null || from <= today)
		return 'Replanning must start after the clock date (UTC).';
	if (
		saved.id !== input.id ||
		saved.startDate !== input.startDate ||
		saved.goal.date !== input.goal.date
	)
		return 'Replanning must keep the saved plan ID, start date and goal date.';
	return from >= input.goal.date ? 'No days remain to replan before the goal.' : null;
}

/**
 * The weekly minute ceiling: the summed daily availability, each day's minutes being a
 * maximum. A legacy plan's requested limit and tier maximum can only lower it. A ceiling,
 * not a quota.
 */
export function weeklyCeiling(
	input: Pick<GeneratePlanInput, 'weeklyMinutes' | 'volumeTier' | 'availability'>
): number {
	const available = input.availability.reduce((sum, day) => sum + day.minutes, 0);
	return Math.min(
		input.weeklyMinutes ?? Infinity,
		input.volumeTier ? VOLUME_TIERS[input.volumeTier][1] : Infinity,
		available
	);
}
