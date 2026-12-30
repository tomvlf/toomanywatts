// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { AuditSource } from './model';

/**
 * Goal-based coaching domain model (GB 1.1).
 *
 * Goal-based coaching plans an event; a plan without one stays with the legacy
 * season planner. The athlete picks a structured goal, start date, goal date and
 * recurring weekdays — no minutes are entered. The coach proposes session role,
 * duration, intensity and workout for every selected local weekday. Daily load
 * guardrails can ease a future goal session; its other guardrails remain warning-only.
 */

/** Which planner made a plan; the goal the athlete picks decides it. */
export type PlanningMode = 'legacy' | 'goal-directed';

/** Structured goal input for goal-based coaching. The athlete chooses an approved
 * template explicitly (see goal-templates.ts); no minutes are entered. Sport comes
 * from the chosen template and defaults the slot sport and workout filtering. */
export type GoalRequirements = Readonly<{
	/** The sport of the goal. */
	sport: SportId;
}>;

/** A recurring available weekday in goal-based mode. Deliberately no minutes. */
export type GoalAvailableDay = Readonly<{
	/** The day of the week; 0 is Sunday. */
	weekday: number;
	/** The sport of that day; missing means the sport of the goal. */
	sport?: SportId;
	/**
	 * True on the one day the athlete says can hold the week's longest session; the long
	 * session role goes there instead of the week's first day.
	 */
	longest?: boolean;
}>;

/** Capacity vector for goal assessment: required, demonstrated, projected. */
export type CapacityVector = Readonly<{
	/** Minutes of training in a week; null when unknown. */
	weeklyMinutes: number | null;
	/** The longest session in minutes; null when unknown. */
	longestSessionMinutes: number | null;
	/** Hard minutes in a week; null when unknown. */
	intensityMinutes: number | null;
	/** The training load, kept apart for each way of measuring it. */
	loadByMethod: readonly SportLoad[];
}>;

/** One sport's load using a single compatible method. Never combine incompatible methods. */
export type SportLoad = Readonly<{
	/** The sport. */
	sport: SportId;
	/** How the load was measured. */
	loadMethod: LoadStrategy;
	/** The load of a week; null when unknown. */
	weeklyTss: number | null;
}>;

/** A single gap between required and demonstrated/projected capacity. */
export type GoalGap = Readonly<{
	/** What the gap is about. */
	field: keyof Omit<CapacityVector, 'loadByMethod'>;
	/** What the goal asks. */
	required: number | null;
	/** What the athlete has shown. */
	demonstrated: number | null;
	/** What the plan would reach. */
	projected: number | null;
}>;

/** Result of assessing a structured goal against history and trajectory. */
export type GoalAssessment = Readonly<{
	/** What the goal asks. */
	required: CapacityVector;
	/** What the athlete has shown. */
	demonstrated: CapacityVector;
	/** What the plan would reach. */
	projectedSchedule: CapacityVector;
	/** The differences. */
	gaps: readonly GoalGap[];
	/** Whether the athlete is on course; unknown with too little history. */
	status: 'unknown' | 'behind' | 'on-track';
	/** How sure the coach is. */
	confidence: 'low' | 'medium';
	/** What the coach had to assume. */
	assumptions: readonly AppliedRule[];
}>;

/** Stable policy identifier plus the explanation captured when the decision was made. */
export type AppliedRule = Readonly<{ id: string; explanation: string }>;

/** Guardrail outcome shown for goal-based plans; daily load may also adapt the plan separately. */
export type GuardrailWarning = Readonly<{
	/** The unique name of the warning. */
	id: string;
	/** The rule it comes from. */
	ruleId: string;
	/** `info` is a figure without a limit, never a warning. */
	status: 'warning' | 'unavailable' | 'info';
	/** The reason in words. */
	explanation: string;
	/** The plan. */
	planId: ID;
	/** The version of the plan that was checked. */
	planRevision: number;
}>;

/** A versioned goal template with owner-approved numeric heuristics.
 * The athlete picks one explicitly by id; sport comes from the template. */
export type GoalTemplate = Readonly<{
	/** The unique name of the template. */
	id: string;
	/** The version of its numbers. */
	version: number;
	/** Its name on screen. */
	name: string;
	/** The sport. */
	sport: SportId;
	/** Event length in consecutive days; 1 = single-day event. */
	stages: number;
	/** What the event asks. */
	required: CapacityVector;
}>;

/**
 * A road of the athlete's own as the goal of a plan, frozen on the day it was chosen: renaming or
 * removing the route later changes nothing about the plan. It holds no place on the map.
 */
export type GoalRoute = Readonly<{
	/** The saved route it came from. */
	routeId: ID;
	/** The name of the route on that day; null when it had none. */
	name: string | null;
	/** Its length, in metres. */
	lengthM: number;
	/** The metres it climbs. */
	climbedM: number;
	/** How long it should take this athlete, in minutes without stops. */
	estimatedMinutes: number;
	/** What to train for: minutes a week, the longest ride and hard minutes a week. */
	required: Readonly<{
		weeklyMinutes: number;
		longestSessionMinutes: number;
		intensityMinutes: number;
	}>;
}>;

/** Input for generating a goal-based plan. Weekdays only, no minutes. */
export type GenerateGoalPlanInput = Readonly<{
	/** The unique name of the new plan. */
	id: ID;
	/** What the goal asks. */
	goal: GoalRequirements;
	/** The name of the goal. */
	goalName: string;
	/** The first day of the plan. */
	startDate: string;
	/** The day of the goal. */
	goalDate: string;
	/** IANA timezone name, e.g. 'Europe/Amsterdam'. Stored in the plan. */
	timeZone: string;
	/** The days the athlete can train. */
	days: readonly GoalAvailableDay[];
	/** The athlete's own road, when that is the goal. */
	route?: GoalRoute;
	/** The plan this one replaces after a mode switch; the old plan stays saved. */
	replaces?: ID;
	/** AI-authored plans record who asked; absent on the athlete's own form. */
	source?: AuditSource;
}>;

/** Session role assigned by the goal planner. */
export type GoalSessionRole = 'long' | 'endurance' | 'intensity' | 'recovery';

/** One prescribed session in a goal-based plan. */
export type GoalPlannedSession = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** The day. */
	date: string;
	/** The sport of the slot's weekday, or the goal sport when the day names none. */
	sport: SportId;
	/** What the session is for. */
	role: GoalSessionRole;
	/** The workout to do. */
	workoutId: ID;
	/** Planned minutes. */
	minutes: number;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The training load it should give; null when unknown. */
	estimatedTss: number | null;
	/** How the load was worked out. */
	loadMethod?: LoadStrategy;
	/** The rules that led to it. */
	appliedRules: readonly AppliedRule[];
}>;
