// SPDX-License-Identifier: Apache-2.0

/**
 * Versioned goal trajectory (GB 3.2).
 *
 * Interpolates from demonstrated capacity toward required checkpoints over
 * the remaining horizon. Produces weekly targets for minutes, longest session
 * and intensity, plus compatible load.
 *
 * Pure function: deterministic, no I/O, no clock reads. The caller supplies
 * the current day and goal day as calendar day strings.
 *
 * Checkpoints (GOAL_TRAJECTORY_CHECKPOINTS = [0.5, 0.85]) are fractions of
 * the remaining horizon where capacity is evaluated. Linear interpolation
 * between demonstrated (today) and required (goal day).
 */

import type { CapacityVector, AppliedRule } from '../goal-model';
import { GOAL_TRAJECTORY_CHECKPOINTS } from './goal-templates';
import {
	calendarDayDiff,
	isValidCalendarDay,
	validateTimeZone
} from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/** A weekly target produced by the trajectory. */
export type TrajectoryWeekTarget = Readonly<{
	/** Calendar day string (YYYY-MM-DD) of the week start. */
	weekStart: string;
	/** Fraction of the horizon elapsed at this week (0 = today, 1 = goal day). */
	progress: number;
	/** Target capacity for this week. */
	target: CapacityVector;
	/** Rules applied to derive this target. */
	appliedRules: readonly AppliedRule[];
}>;

/** Fields interpolated along the trajectory. */
const INTERPOLATED_FIELDS = [
	'weeklyMinutes',
	'longestSessionMinutes',
	'intensityMinutes'
] as const;

/**
 * Compute the projected capacity at a given progress fraction (0..1).
 * Linear interpolation from demonstrated (0) to required (1).
 * Null demonstrated values stay null (unknown, not zero).
 * Null required values mean no target for that field.
 */
export function projectCapacity(
	demonstrated: CapacityVector,
	required: CapacityVector,
	progress: number
): CapacityVector {
	const clamped = Math.max(0, Math.min(1, progress));
	const result: Record<string, number | null> = {};
	for (const field of INTERPOLATED_FIELDS) {
		const dem = demonstrated[field];
		const req = required[field];
		if (req === null) {
			result[field] = null;
		} else if (dem === null) {
			// No demonstrated baseline: project from zero toward required.
			// This is honest — the athlete has no history, so any progress
			// starts from nothing. The confidence label carries the uncertainty.
			result[field] = Math.round(req * clamped);
		} else {
			result[field] = Math.round(dem + (req - dem) * clamped);
		}
	}
	return {
		weeklyMinutes: result.weeklyMinutes as number | null,
		longestSessionMinutes: result.longestSessionMinutes as number | null,
		intensityMinutes: result.intensityMinutes as number | null,
		loadByMethod: demonstrated.loadByMethod
	};
}

/**
 * Compute weekly trajectory targets from today to the goal day.
 * Returns one target per week, with checkpoint fractions marked.
 * Returns err when the calendar days or the timezone are invalid, or when
 * the goal day is not after the start day.
 *
 * @param demonstrated Current demonstrated capacity (from 56-day history)
 * @param required Required capacity (from the goal template)
 * @param startDay Calendar day string (YYYY-MM-DD) of today
 * @param goalDay Calendar day string (YYYY-MM-DD) of the goal
 * @param timeZone IANA timezone for calendar arithmetic
 */
export function computeTrajectory(
	demonstrated: CapacityVector,
	required: CapacityVector,
	startDay: string,
	goalDay: string,
	timeZone: string
): Result<readonly TrajectoryWeekTarget[]> {
	const zone = validateTimeZone(timeZone);
	if (!zone.ok) return err(zone.error);
	if (!isValidCalendarDay(startDay) || !isValidCalendarDay(goalDay)) {
		return err('Invalid calendar day in trajectory computation.');
	}
	const totalDays = calendarDayDiff(startDay, goalDay, zone.timeZone);
	if (totalDays <= 0) {
		return err('Goal day must be after the start day.');
	}

	const targets: TrajectoryWeekTarget[] = [];
	const totalWeeks = Math.ceil(totalDays / 7);

	for (let week = 0; week < totalWeeks; week++) {
		const weekStartDay = addDays(startDay, week * 7);
		const dayOffset = week * 7;
		const progress = Math.min(1, dayOffset / totalDays);

		const target = projectCapacity(demonstrated, required, progress);
		const appliedRules: AppliedRule[] = [
			{
				id: 'goal-trajectory',
				explanation: `Week ${week + 1}: linear interpolation at ${Math.round(progress * 100)}% of the ${totalDays}-day horizon. Checkpoints at ${GOAL_TRAJECTORY_CHECKPOINTS.map((c) => `${c * 100}%`).join(', ')}.`
			}
		];

		// Mark checkpoint weeks.
		for (const checkpoint of GOAL_TRAJECTORY_CHECKPOINTS) {
			const checkpointDay = Math.round(totalDays * checkpoint);
			if (dayOffset <= checkpointDay && dayOffset + 7 > checkpointDay) {
				appliedRules.push({
					id: 'goal-trajectory',
					explanation: `Checkpoint at ${checkpoint * 100}% of horizon falls in this week.`
				});
			}
		}

		targets.push({
			weekStart: weekStartDay,
			progress,
			target,
			appliedRules
		});
	}

	return ok(targets);
}

/** Add days to a calendar day string using UTC arithmetic (zone-independent for day counts). */
function addDays(day: string, days: number): string {
	const [year, month, dayNum] = day.split('-').map(Number);
	const target = new Date(Date.UTC(year, month - 1, dayNum + days, 12, 0, 0));
	const y = target.getUTCFullYear();
	const m = String(target.getUTCMonth() + 1).padStart(2, '0');
	const d = String(target.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}
