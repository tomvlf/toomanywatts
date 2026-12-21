// SPDX-License-Identifier: Apache-2.0

/**
 * Goal-based coaching domain model (GB 1.1 preview — full contracts in fase 1).
 * Defined here so the UI mode dispatcher (GB 0.3) has a stable import.
 */

/** The athlete explicitly chooses legacy or goal-based coaching before creating a plan. */
export type PlanningMode = 'legacy' | 'goal-directed';

/** Structured goal input for goal-based coaching. No minutes are entered. */
export type GoalRequirements = {
	sport: string;
	intent: 'complete' | 'perform';
	targetDurationMinutes: number | null;
	targetDistanceM: number | null;
	targetElevationM: number | null;
	surface: 'road' | 'gravel' | 'mtb' | null;
	terrain: 'flat' | 'rolling' | 'mountain' | null;
};

/** A recurring available weekday in goal-based mode. Deliberately no minutes. */
export type AvailableDay = {
	weekday: number;
	sport?: string;
};

/** Capacity vector for goal assessment: required, demonstrated, projected. */
export type CapacityVector = {
	weeklyMinutes: number | null;
	longestSessionMinutes: number | null;
	goalSpecificMinutes: number | null;
	elevationM: number | null;
	intensityMinutes: number | null;
};

/** A single gap between required and demonstrated/projected capacity. */
export type GoalGap = {
	field: keyof CapacityVector;
	required: number | null;
	demonstrated: number | null;
	projected: number | null;
};

/** Result of assessing a structured goal against history and trajectory. */
export type GoalAssessment = {
	required: CapacityVector;
	demonstrated: CapacityVector;
	projectedSchedule: CapacityVector;
	gaps: readonly GoalGap[];
	status: 'unknown' | 'behind' | 'on-track' | 'calendar-gap' | 'catalog-gap' | 'specificity-gap';
	confidence: 'low' | 'medium';
};

/** Warning-only guardrail outcome for goal-based plans. Never mutates the plan. */
export type GuardrailWarning = {
	id: string;
	ruleId: string;
	status: 'warning' | 'unavailable';
	explanation: string;
	planId: string;
	planRevision: number;
};
