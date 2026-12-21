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
	{ id: 'goal-warning-only', explanation: 'Guardrail breaches warn; never mutate the plan' }
] as const;
