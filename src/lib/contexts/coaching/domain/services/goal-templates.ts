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
/** The longest ride, in minutes. */
export const GRAN_FONDO_LONGEST_SESSION_MINUTES = 240;
/** Hard minutes in a week. */
export const GRAN_FONDO_INTENSITY_MINUTES = 108;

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
/** The longest ride, in minutes. */
export const GRAN_FONDO_PERFORM_LONGEST_SESSION_MINUTES = 300;
/** Hard minutes in a week. */
export const GRAN_FONDO_PERFORM_INTENSITY_MINUTES = 132;

/** The same event, for an athlete with a target time. */
export const GRAN_FONDO_PERFORM_TEMPLATE: GoalTemplate = {
	id: 'gran-fondo-perform',
	version: 1,
	name: 'Gran Fondo perform (time target)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: GRAN_FONDO_PERFORM_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_PERFORM_LONGEST_SESSION_MINUTES,
		intensityMinutes: GRAN_FONDO_PERFORM_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/** Century ride — road, complete a ~100 km event. */
export const CENTURY_WEEKLY_MINUTES = 540;
/** The longest ride, in minutes. */
export const CENTURY_LONGEST_SESSION_MINUTES = 240;
/** Hard minutes in a week. */
export const CENTURY_INTENSITY_MINUTES = 108;

/** The template of the 100 km ride. */
export const CENTURY_TEMPLATE: GoalTemplate = {
	id: 'century',
	version: 1,
	name: 'Century ride (~100 km)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: CENTURY_WEEKLY_MINUTES,
		longestSessionMinutes: CENTURY_LONGEST_SESSION_MINUTES,
		intensityMinutes: CENTURY_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

/**
 * Holiday rides — road, complete casual ~60 km rides. No direct source covers
 * this template; every number is an owner-approved product choice (2026-12-22).
 */
export const HOLIDAY_RIDES_WEEKLY_MINUTES = 180;
/** The longest ride, in minutes. */
export const HOLIDAY_RIDES_LONGEST_SESSION_MINUTES = 120;
/** Hard minutes in a week. */
export const HOLIDAY_RIDES_INTENSITY_MINUTES = 36;

/** The template of rides on holiday. */
export const HOLIDAY_RIDES_TEMPLATE: GoalTemplate = {
	id: 'holiday-rides',
	version: 1,
	name: 'Holiday rides (~60 km)',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: HOLIDAY_RIDES_WEEKLY_MINUTES,
		longestSessionMinutes: HOLIDAY_RIDES_LONGEST_SESSION_MINUTES,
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
/** The longest run, in minutes. */
export const HALF_MARATHON_LONGEST_SESSION_MINUTES = 110;
/** Hard minutes in a week. */
export const HALF_MARATHON_INTENSITY_MINUTES = 48;

/** The template of the half marathon. */
export const HALF_MARATHON_TEMPLATE: GoalTemplate = {
	id: 'half-marathon',
	version: 1,
	name: 'Half marathon (~21 km)',
	sport: 'run',
	stages: 1,
	required: {
		weeklyMinutes: HALF_MARATHON_WEEKLY_MINUTES,
		longestSessionMinutes: HALF_MARATHON_LONGEST_SESSION_MINUTES,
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
/** The longest run, in minutes. */
export const MARATHON_LONGEST_SESSION_MINUTES = 180;
/** Hard minutes in a week. */
export const MARATHON_INTENSITY_MINUTES = 72;

/** The template of the marathon. */
export const MARATHON_TEMPLATE: GoalTemplate = {
	id: 'marathon',
	version: 1,
	name: 'Marathon (~42 km)',
	sport: 'run',
	stages: 1,
	required: {
		weeklyMinutes: MARATHON_WEEKLY_MINUTES,
		longestSessionMinutes: MARATHON_LONGEST_SESSION_MINUTES,
		intensityMinutes: MARATHON_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

export const SWIM_1500_TEMPLATE: GoalTemplate = {
	id: 'swim-1500',
	version: 1,
	name: '1,500 m swim',
	sport: 'swim',
	stages: 1,
	required: {
		weeklyMinutes: 150,
		longestSessionMinutes: 60,
		intensityMinutes: 30,
		loadByMethod: []
	}
};

export const OPEN_WATER_3_TEMPLATE: GoalTemplate = {
	id: 'open-water-3',
	version: 1,
	name: '3 km swim',
	sport: 'swim',
	stages: 1,
	required: {
		weeklyMinutes: 180,
		longestSessionMinutes: 75,
		intensityMinutes: 36,
		loadByMethod: []
	}
};

export const OPEN_WATER_5_TEMPLATE: GoalTemplate = {
	id: 'open-water-5',
	version: 1,
	name: '5 km swim',
	sport: 'swim',
	stages: 1,
	required: {
		weeklyMinutes: 240,
		longestSessionMinutes: 105,
		intensityMinutes: 48,
		loadByMethod: []
	}
};

/** A 2,000 m rowing race, on the machine or on the water. Our own starting numbers, not from a source. */
export const ROW_2000_TEMPLATE: GoalTemplate = {
	id: 'row-2000',
	version: 1,
	name: '2,000 m row',
	sport: 'row',
	stages: 1,
	required: {
		weeklyMinutes: 240,
		longestSessionMinutes: 70,
		intensityMinutes: 48,
		loadByMethod: []
	}
};

/** A head race of about 6 km on a river. Our own starting numbers, not from a source. */
export const HEAD_RACE_TEMPLATE: GoalTemplate = {
	id: 'head-race',
	version: 1,
	name: 'Head race (about 6 km)',
	sport: 'row',
	stages: 1,
	required: {
		weeklyMinutes: 240,
		longestSessionMinutes: 75,
		intensityMinutes: 48,
		loadByMethod: []
	}
};

/** A half marathon on the rowing machine. Our own starting numbers, not from a source. */
export const ROW_HALF_TEMPLATE: GoalTemplate = {
	id: 'row-half',
	version: 1,
	name: 'Row half marathon (21 km)',
	sport: 'row',
	stages: 1,
	required: {
		weeklyMinutes: 270,
		longestSessionMinutes: 100,
		intensityMinutes: 54,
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
/** Minutes of training in a week. */
export const MOUNTAIN_STAGE_5_WEEKLY_MINUTES = 720;
/** The longest ride, in minutes. */
export const MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES = 300;
/** Hard minutes in a week. */
export const MOUNTAIN_STAGE_5_INTENSITY_MINUTES = 144;

/** The template of the stage race in the mountains. */
export const MOUNTAIN_STAGE_5_TEMPLATE: GoalTemplate = {
	id: 'mountain-stage-5',
	version: 1,
	name: 'Mountain stage race (5 days)',
	sport: 'ride',
	stages: MOUNTAIN_STAGE_5_DAYS,
	required: {
		weeklyMinutes: MOUNTAIN_STAGE_5_WEEKLY_MINUTES,
		longestSessionMinutes: MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES,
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
/** Minutes of training in a week. */
export const TRAIL_STAGE_5_WEEKLY_MINUTES = 360;
/** The longest run, in minutes. */
export const TRAIL_STAGE_5_LONGEST_SESSION_MINUTES = 150;
/** Hard minutes in a week. */
export const TRAIL_STAGE_5_INTENSITY_MINUTES = 72;

/** The template of the stage race on trails. */
export const TRAIL_STAGE_5_TEMPLATE: GoalTemplate = {
	id: 'trail-stage-5',
	version: 1,
	name: 'Trail stage race (5 days)',
	sport: 'run',
	stages: TRAIL_STAGE_5_DAYS,
	required: {
		weeklyMinutes: TRAIL_STAGE_5_WEEKLY_MINUTES,
		longestSessionMinutes: TRAIL_STAGE_5_LONGEST_SESSION_MINUTES,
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
	SWIM_1500_TEMPLATE,
	OPEN_WATER_3_TEMPLATE,
	OPEN_WATER_5_TEMPLATE,
	ROW_2000_TEMPLATE,
	HEAD_RACE_TEMPLATE,
	ROW_HALF_TEMPLATE,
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
