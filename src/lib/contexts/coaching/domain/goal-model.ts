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
 * duration, intensity and workout for every selected local weekday. Goal
 * guardrails are warning-only: they never block, mutate, replace, withhold or
 * replan a goal plan.
 */

/** Which planner made a plan; the goal the athlete picks decides it. */
export type PlanningMode = 'legacy' | 'goal-directed';

/** Structured goal input for goal-based coaching. The athlete chooses an approved
 * template explicitly (see goal-templates.ts); no minutes are entered. Sport comes
 * from the chosen template and defaults the slot sport and workout filtering. */
export type GoalRequirements = Readonly<{
	sport: SportId;
}>;

/** A recurring available weekday in goal-based mode. Deliberately no minutes. */
export type GoalAvailableDay = Readonly<{
	weekday: number;
	sport?: SportId;
}>;

/** Capacity vector for goal assessment: required, demonstrated, projected. */
export type CapacityVector = Readonly<{
	weeklyMinutes: number | null;
	longestSessionMinutes: number | null;
	intensityMinutes: number | null;
	loadByMethod: readonly SportLoad[];
}>;

/** One sport's load using a single compatible method. Never combine incompatible methods. */
export type SportLoad = Readonly<{
	sport: SportId;
	loadMethod: LoadStrategy;
	weeklyTss: number | null;
}>;

/** A single gap between required and demonstrated/projected capacity. */
export type GoalGap = Readonly<{
	field: keyof Omit<CapacityVector, 'loadByMethod'>;
	required: number | null;
	demonstrated: number | null;
	projected: number | null;
}>;

/** Result of assessing a structured goal against history and trajectory. */
export type GoalAssessment = Readonly<{
	required: CapacityVector;
	demonstrated: CapacityVector;
	projectedSchedule: CapacityVector;
	gaps: readonly GoalGap[];
	status: 'unknown' | 'behind' | 'on-track';
	confidence: 'low' | 'medium';
	assumptions: readonly AppliedRule[];
}>;

/** Stable policy identifier plus the explanation captured when the decision was made. */
export type AppliedRule = Readonly<{ id: string; explanation: string }>;

/** Warning-only guardrail outcome for goal-based plans. Never mutates the plan. */
export type GuardrailWarning = Readonly<{
	id: string;
	ruleId: string;
	/** `info` is a figure without a limit, never a warning. */
	status: 'warning' | 'unavailable' | 'info';
	explanation: string;
	planId: ID;
	planRevision: number;
}>;

/** A versioned goal template with owner-approved numeric heuristics.
 * The athlete picks one explicitly by id; sport comes from the template. */
export type GoalTemplate = Readonly<{
	id: string;
	version: number;
	name: string;
	sport: SportId;
	/** Event length in consecutive days; 1 = single-day event. */
	stages: number;
	required: CapacityVector;
}>;

/** Input for generating a goal-based plan. Weekdays only, no minutes. */
export type GenerateGoalPlanInput = Readonly<{
	id: ID;
	goal: GoalRequirements;
	goalName: string;
	startDate: string;
	goalDate: string;
	/** IANA timezone name, e.g. 'Europe/Amsterdam'. Stored in the plan. */
	timeZone: string;
	days: readonly GoalAvailableDay[];
	/** The plan this one replaces after a mode switch; the old plan stays saved. */
	replaces?: ID;
	/** AI-authored plans record who asked; absent on the athlete's own form. */
	source?: AuditSource;
}>;

/** Session role assigned by the goal planner. */
export type GoalSessionRole = 'long' | 'endurance' | 'intensity' | 'recovery';

/** One prescribed session in a goal-based plan. */
export type GoalPlannedSession = Readonly<{
	id: ID;
	date: string;
	/** The sport of the slot's weekday, or the goal sport when the day names none. */
	sport: SportId;
	role: GoalSessionRole;
	workoutId: ID;
	minutes: number;
	intensity: 'easy' | 'hard';
	estimatedTss: number | null;
	loadMethod?: LoadStrategy;
	appliedRules: readonly AppliedRule[];
}>;
