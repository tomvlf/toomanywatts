// SPDX-License-Identifier: Apache-2.0

/**
 * Versioned goal templates for goal-based coaching.
 *
 * The athlete chooses one template explicitly by id; no constants are invented
 * for an unmatched choice (`getGoalTemplate` returns `goal-template-unavailable`).
 *
 * Every numeric heuristic here is a product choice owned by the repo owner and
 * recorded in docs/coach-evidence.md with its rationale and evidence label.
 * Weekly volumes follow cited coaching convention or a published plan analysis;
 * intensity minutes follow the polarized ~80/20 distribution [Seiler 2010;
 * Stöggl & Sperlich 2014], with the exact 20% share ours. Multi-day templates
 * add a stage count; their planner rule for consecutive hard days is a rule of
 * thumb, with guardrail warnings expected. Template version: 3 (2026-12-22:
 * explicit template choice; gran-fondo re-based on sources and bumped to
 * version 2; five templates added; multi-day stage support with two stage-race
 * templates added, owner-approved 2026-12-22).
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GoalTemplate } from '../goal-model';

/** Rolling history window for goal assessment, in local calendar days. */
export const GOAL_HISTORY_DAYS = 56;

/** Trajectory checkpoints as fractions of the remaining horizon (0 = today, 1 = goal day). */
export const GOAL_TRAJECTORY_CHECKPOINTS = [0.5, 0.85] as const;

/**
 * Gran Fondo voltooien — road, complete the event (~120 km, ~1500 m).
 * Weekly volume re-based 2026-12-22 on ProCyclingCoaching's 8–10 h/week for
 * 100–140 km fondos; long rides build toward the full event distance.
 */
export const GRAN_FONDO_WEEKLY_MINUTES = 540;
export const GRAN_FONDO_LONGEST_SESSION_MINUTES = 240;
export const GRAN_FONDO_ELEVATION_M = 1500;
export const GRAN_FONDO_INTENSITY_MINUTES = 108;
export const GRAN_FONDO_GOAL_SPECIFIC_MINUTES = 120;

/** The Gran Fondo template as a versioned GoalTemplate (version 2, 2026-12-22). */
export const GRAN_FONDO_TEMPLATE: GoalTemplate = {
	id: 'gran-fondo',
	version: 2,
	name: 'Gran Fondo voltooien',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: GRAN_FONDO_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: GRAN_FONDO_GOAL_SPECIFIC_MINUTES,
		elevationM: GRAN_FONDO_ELEVATION_M,
		intensityMinutes: GRAN_FONDO_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Gran Fondo perform — road, time target. Same event profile as gran-fondo,
 * with the 10–12 h/week volume ProCyclingCoaching recommends to "ride it well".
 * Elevation is shared with the gran-fondo event profile.
 */
export const GRAN_FONDO_PERFORM_WEEKLY_MINUTES = 660;
export const GRAN_FONDO_PERFORM_LONGEST_SESSION_MINUTES = 300;
export const GRAN_FONDO_PERFORM_GOAL_SPECIFIC_MINUTES = 180;
export const GRAN_FONDO_PERFORM_INTENSITY_MINUTES = 132;

export const GRAN_FONDO_PERFORM_TEMPLATE: GoalTemplate = {
	id: 'gran-fondo-perform',
	version: 1,
	name: 'Gran Fondo perform (time target)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: GRAN_FONDO_PERFORM_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_PERFORM_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: GRAN_FONDO_PERFORM_GOAL_SPECIFIC_MINUTES,
		elevationM: GRAN_FONDO_ELEVATION_M,
		intensityMinutes: GRAN_FONDO_PERFORM_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/** Century ride — road, complete a ~100 km event. */
export const CENTURY_WEEKLY_MINUTES = 540;
export const CENTURY_LONGEST_SESSION_MINUTES = 240;
export const CENTURY_GOAL_SPECIFIC_MINUTES = 60;
export const CENTURY_ELEVATION_M = 600;
export const CENTURY_INTENSITY_MINUTES = 108;

export const CENTURY_TEMPLATE: GoalTemplate = {
	id: 'century',
	version: 1,
	name: 'Century ride (~100 km)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: CENTURY_WEEKLY_MINUTES,
		longestSessionMinutes: CENTURY_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: CENTURY_GOAL_SPECIFIC_MINUTES,
		elevationM: CENTURY_ELEVATION_M,
		intensityMinutes: CENTURY_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Holiday rides — road, complete casual ~60 km rides. No direct source covers
 * this template; every number is an owner-approved product choice (2026-12-22).
 */
export const HOLIDAY_RIDES_WEEKLY_MINUTES = 180;
export const HOLIDAY_RIDES_LONGEST_SESSION_MINUTES = 120;
export const HOLIDAY_RIDES_GOAL_SPECIFIC_MINUTES = 30;
export const HOLIDAY_RIDES_ELEVATION_M = 300;
export const HOLIDAY_RIDES_INTENSITY_MINUTES = 36;

export const HOLIDAY_RIDES_TEMPLATE: GoalTemplate = {
	id: 'holiday-rides',
	version: 1,
	name: 'Holiday rides (~60 km)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: HOLIDAY_RIDES_WEEKLY_MINUTES,
		longestSessionMinutes: HOLIDAY_RIDES_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: HOLIDAY_RIDES_GOAL_SPECIFIC_MINUTES,
		elevationM: HOLIDAY_RIDES_ELEVATION_M,
		intensityMinutes: HOLIDAY_RIDES_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Half marathon — run, complete ~21 km. Weekly volume and the long run follow
 * coaching convention (Coach Parry; Runner's World): three short runs plus a
 * long run building to ~18 km, converted at a 10 km/h conversational pace.
 */
export const HALF_MARATHON_WEEKLY_MINUTES = 240;
export const HALF_MARATHON_LONGEST_SESSION_MINUTES = 110;
export const HALF_MARATHON_GOAL_SPECIFIC_MINUTES = 45;
export const HALF_MARATHON_ELEVATION_M = 300;
export const HALF_MARATHON_INTENSITY_MINUTES = 48;

export const HALF_MARATHON_TEMPLATE: GoalTemplate = {
	id: 'half-marathon',
	version: 1,
	name: 'Half marathon (~21 km)',
	sport: 'run',
	stages: 1,
	required: {
		weeklyMinutes: HALF_MARATHON_WEEKLY_MINUTES,
		longestSessionMinutes: HALF_MARATHON_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: HALF_MARATHON_GOAL_SPECIFIC_MINUTES,
		elevationM: HALF_MARATHON_ELEVATION_M,
		intensityMinutes: HALF_MARATHON_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Marathon — run, complete ~42 km. Weekly volume follows the published analysis
 * of 92 sub-elite 12-week plans (Sports Med Open 2024): finisher groups averaged
 * 43–59 km/week; ~54–60 km at a 10 km/h conversational pace is our conversion.
 */
export const MARATHON_WEEKLY_MINUTES = 360;
export const MARATHON_LONGEST_SESSION_MINUTES = 180;
export const MARATHON_GOAL_SPECIFIC_MINUTES = 60;
export const MARATHON_ELEVATION_M = 600;
export const MARATHON_INTENSITY_MINUTES = 72;

export const MARATHON_TEMPLATE: GoalTemplate = {
	id: 'marathon',
	version: 1,
	name: 'Marathon (~42 km)',
	sport: 'run',
	stages: 1,
	required: {
		weeklyMinutes: MARATHON_WEEKLY_MINUTES,
		longestSessionMinutes: MARATHON_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: MARATHON_GOAL_SPECIFIC_MINUTES,
		elevationM: MARATHON_ELEVATION_M,
		intensityMinutes: MARATHON_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Mountain stage race — road, five consecutive hard stages with big climbing.
 * Weekly volume follows ProCyclingCoaching's 12–16 h/week for mountain events
 * with 3,000 m+ climbing [Novak 2026]; the longest session is one stage day.
 * The planner schedules hard sessions on consecutive selected days to train
 * back-to-back stage load (rule 'multi-day-stages', rule of thumb).
 */
export const MOUNTAIN_STAGE_5_DAYS = 5;
export const MOUNTAIN_STAGE_5_WEEKLY_MINUTES = 720;
export const MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES = 300;
export const MOUNTAIN_STAGE_5_GOAL_SPECIFIC_MINUTES = 240;
export const MOUNTAIN_STAGE_5_ELEVATION_M = 3000;
export const MOUNTAIN_STAGE_5_INTENSITY_MINUTES = 144;

export const MOUNTAIN_STAGE_5_TEMPLATE: GoalTemplate = {
	id: 'mountain-stage-5',
	version: 1,
	name: 'Mountain stage race (5 days)',
	sport: 'ride',
	stages: MOUNTAIN_STAGE_5_DAYS,
	required: {
		weeklyMinutes: MOUNTAIN_STAGE_5_WEEKLY_MINUTES,
		longestSessionMinutes: MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: MOUNTAIN_STAGE_5_GOAL_SPECIFIC_MINUTES,
		elevationM: MOUNTAIN_STAGE_5_ELEVATION_M,
		intensityMinutes: MOUNTAIN_STAGE_5_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Trail stage race — run, five consecutive stages in the mountains. Weekly
 * volume is floored at marathon-plan levels [Knopp 2024]; the remaining
 * numbers are owner-approved product choices (no direct source for running
 * stage races). Same multi-day scheduling rule as the mountain stage race.
 */
export const TRAIL_STAGE_5_DAYS = 5;
export const TRAIL_STAGE_5_WEEKLY_MINUTES = 360;
export const TRAIL_STAGE_5_LONGEST_SESSION_MINUTES = 150;
export const TRAIL_STAGE_5_GOAL_SPECIFIC_MINUTES = 90;
export const TRAIL_STAGE_5_ELEVATION_M = 2000;
export const TRAIL_STAGE_5_INTENSITY_MINUTES = 72;

export const TRAIL_STAGE_5_TEMPLATE: GoalTemplate = {
	id: 'trail-stage-5',
	version: 1,
	name: 'Trail stage race (5 days)',
	sport: 'run',
	stages: TRAIL_STAGE_5_DAYS,
	required: {
		weeklyMinutes: TRAIL_STAGE_5_WEEKLY_MINUTES,
		longestSessionMinutes: TRAIL_STAGE_5_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: TRAIL_STAGE_5_GOAL_SPECIFIC_MINUTES,
		elevationM: TRAIL_STAGE_5_ELEVATION_M,
		intensityMinutes: TRAIL_STAGE_5_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/** Every owner-approved goal template, in stable order. */
export const GOAL_TEMPLATES: readonly GoalTemplate[] = [
	GRAN_FONDO_TEMPLATE,
	GRAN_FONDO_PERFORM_TEMPLATE,
	CENTURY_TEMPLATE,
	HOLIDAY_RIDES_TEMPLATE,
	HALF_MARATHON_TEMPLATE,
	MARATHON_TEMPLATE,
	MOUNTAIN_STAGE_5_TEMPLATE,
	TRAIL_STAGE_5_TEMPLATE
];

/**
 * Look up an approved template by the id the athlete explicitly chose.
 * Returns `goal-template-unavailable` for an unknown id; no constants are invented.
 */
export function getGoalTemplate(id: string): Result<GoalTemplate> {
	const template = GOAL_TEMPLATES.find((candidate) => candidate.id === id);
	if (!template) {
		return err(`goal-template-unavailable: no approved template with id '${id}'.`);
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
	{ id: 'goal-template-match', explanation: "Applies the goal template the athlete explicitly chose" },
	{
		id: 'goal-template-unavailable',
		explanation: 'No approved template with the chosen id; no constants invented'
	},
	{ id: 'goal-assessment', explanation: 'Compares required, demonstrated and projected capacity' },
	{ id: 'goal-trajectory', explanation: 'Interpolates capacity toward required checkpoints' },
	{ id: 'goal-session-prescription', explanation: 'Assigns deterministic session roles per weekday' },
	{ id: 'goal-warning-only', explanation: 'Guardrail breaches warn; never mutate the plan' },
	{
		id: 'multi-day-stages',
		explanation: 'Multi-day goals schedule hard sessions on consecutive selected days to train back-to-back stage load'
	},
	{
		id: 'specificity-gap',
		explanation: 'No catalog workout honestly covers the goal specificity; never inferred from indoor workouts'
	}
] as const;
