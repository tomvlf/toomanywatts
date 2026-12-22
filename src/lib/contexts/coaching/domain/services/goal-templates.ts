// SPDX-License-Identifier: Apache-2.0

/**
 * Versioned goal templates for goal-based coaching.
 *
 * Every numeric heuristic here is a product choice owned by the repo owner,
 * recorded in docs/coach-evidence.md with its rationale and evidence label.
 * If no approved template matches a goal, return `goal-template-unavailable`;
 * never invent constants.
 *
 * Template version: 1 (2026-12-21)
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GoalRequirements, GoalTemplate } from '../goal-model';

/** Rolling history window for goal assessment, in local calendar days. */
export const GOAL_HISTORY_DAYS = 56;

/** Trajectory checkpoints as fractions of the remaining horizon (0 = today, 1 = goal day). */
export const GOAL_TRAJECTORY_CHECKPOINTS = [0.5, 0.85] as const;

/**
 * Gran Fondo voltooien — road, complete intent.
 *
 * A typical recreational gran fondo: ~120 km, ~1500 m elevation, 4–6 h saddle time.
 * Approved by repo owner 2026-12-21.
 */
export const GRAN_FONDO_WEEKLY_MINUTES = 240;
export const GRAN_FONDO_LONGEST_SESSION_MINUTES = 180;
export const GRAN_FONDO_ELEVATION_M = 1500;
export const GRAN_FONDO_INTENSITY_MINUTES = 45;
export const GRAN_FONDO_GOAL_SPECIFIC_MINUTES = 120;

/**
 * The approved Gran Fondo template as a versioned GoalTemplate.
 * Road, complete intent; surface/terrain specificity is matched at workout
 * level by the planner, not here.
 */
export const GRAN_FONDO_TEMPLATE: GoalTemplate = {
	id: 'gran-fondo',
	version: 1,
	name: 'Gran Fondo voltooien',
	sport: 'ride',
	intent: 'complete',
	required: {
		weeklyMinutes: GRAN_FONDO_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: GRAN_FONDO_GOAL_SPECIFIC_MINUTES,
		elevationM: GRAN_FONDO_ELEVATION_M,
		intensityMinutes: GRAN_FONDO_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/** Every owner-approved goal template, in stable order. */
export const GOAL_TEMPLATES: readonly GoalTemplate[] = [GRAN_FONDO_TEMPLATE];

/**
 * Match a structured goal to an approved template on sport and intent.
 * Surface and terrain stay goal requirements for workout-level specificity
 * matching; they never widen template matching on their own.
 * Returns `goal-template-unavailable` when no approved template matches;
 * no constants are invented for an unmatched goal.
 */
export function matchGoalTemplate(goal: GoalRequirements): Result<GoalTemplate> {
	const template = GOAL_TEMPLATES.find(
		(candidate) => candidate.sport === goal.sport && candidate.intent === goal.intent
	);
	if (!template) {
		return err(
			`goal-template-unavailable: no approved template matches a ${goal.sport} goal with intent '${goal.intent}'.`
		);
	}
	return ok(template);
}

/** Minimum confidence threshold: below this many active weeks, confidence is 'low'. */
export const GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS = 4;

/**
 * Goal-based coaching rule IDs, recorded here so the agentic evidence test
 * can verify they are documented in docs/coach-evidence.md. The actual rule
 * logic lives in the goal domain services (fase 1+).
 */
export const GOAL_RULE_IDS = [
	{ id: 'goal-template-match', explanation: 'Matches a structured goal to a versioned template' },
	{ id: 'goal-template-unavailable', explanation: 'No approved template matches; no constants invented' },
	{ id: 'goal-assessment', explanation: 'Compares required, demonstrated and projected capacity' },
	{ id: 'goal-trajectory', explanation: 'Interpolates capacity toward required checkpoints' },
	{ id: 'goal-session-prescription', explanation: 'Assigns deterministic session roles per weekday' },
	{ id: 'goal-warning-only', explanation: 'Guardrail breaches warn; never mutate the plan' },
	{
		id: 'specificity-gap',
		explanation: 'No catalog workout honestly covers the goal specificity; never inferred from indoor workouts'
	}
] as const;
