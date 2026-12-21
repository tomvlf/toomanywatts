// SPDX-License-Identifier: Apache-2.0

/**
 * Goal-based coaching use cases (GB 3.3 / GB 4.2).
 *
 * AssessGoal: read-only assessment of a structured goal against history.
 * PreviewGoalPlan: read-only preview — saves nothing, emits nothing.
 * GenerateGoalPlan: generates and saves a goal-based plan atomically with
 * its audit entry. All return Result, never throw.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	GoalAssessment,
	GoalAvailableDay,
	GoalPlannedSession,
	GoalRequirements,
	GenerateGoalPlanInput,
	AppliedRule
} from '../../domain/goal-model';
import type { GoalHistoryReader, GoalWorkoutCatalog } from '../../domain/goal-ports';
import type { PlanRepository } from '../../domain/ports';
import {
	assessGoal,
	demonstratedFromHistory,
	requiredFromTemplate
} from '../../domain/services/goal-assessment';
import { projectCapacity } from '../../domain/services/goal-trajectory';
import { generateGoalPlan } from '../../domain/services/goal-season-planner';
import type { GoalTemplate } from '../../domain/goal-model';
import { epochToCalendarDay } from '$lib/shared-kernel/calendar-core';

/** Input for goal assessment. */
export type AssessGoalInput = Readonly<{
	goal: GoalRequirements;
	template: GoalTemplate;
	startDay: string;
	goalDay: string;
	timeZone: string;
	days: readonly GoalAvailableDay[];
}>;

/**
 * Assess a structured goal against the athlete's 56-day history.
 * Read-only: no writes, no events. Returns Result, never throws.
 */
export function AssessGoal(deps: {
	history: GoalHistoryReader;
	clock: ClockPort;
}) {
	return async (input: AssessGoalInput): Promise<Result<GoalAssessment>> => {
		try {
			const today = epochToCalendarDay(deps.clock.now(), input.timeZone);
			const historyResult = await deps.history.get(input.timeZone, today);
			if (!historyResult.ok) return err(historyResult.error);

			const required = requiredFromTemplate(input.template);
			const demonstrated = demonstratedFromHistory(historyResult.value);

			// Project capacity at the goal day (progress = 1.0).
			const projected = projectCapacity(demonstrated, required, 1.0);

			// Count active weeks from history for confidence.
			const activeWeeks = historyResult.value.reduce(
				(max, e) => Math.max(max, e.activeWeeks),
				0
			);

			const assessment = assessGoal(required, demonstrated, projected, activeWeeks, [
				{
					id: 'goal-template-match',
					explanation: `Template '${input.template.name}' v${input.template.version} applied.`
				},
				{
					id: 'goal-assessment',
					explanation: `Assessed against ${historyResult.value.length} sport/method history entries over a 56-day window ending ${today}.`
				}
			]);

			return ok(assessment);
		} catch (error) {
			return err(`Goal assessment failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
}

/** Input for goal plan preview. */
export type PreviewGoalPlanInput = AssessGoalInput & {
	workouts?: readonly import('../../domain/goal-ports').GoalWorkoutReference[];
};

/** Preview result: assessment plus generated sessions (not saved). */
export type GoalPlanPreview = Readonly<{
	assessment: GoalAssessment;
	sessions: readonly GoalPlannedSession[];
	emptySlots: readonly { date: string; rule: AppliedRule }[];
	appliedRules: readonly AppliedRule[];
}>;

/**
 * Preview a goal-based plan without saving anything.
 * Uses the same planner as generation; preview saves nothing and emits nothing.
 */
export function PreviewGoalPlan(deps: {
	history: GoalHistoryReader;
	catalog: GoalWorkoutCatalog;
	clock: ClockPort;
}) {
	return async (input: PreviewGoalPlanInput): Promise<Result<GoalPlanPreview>> => {
		try {
			const today = epochToCalendarDay(deps.clock.now(), input.timeZone);

			const [historyResult, catalogResult] = await Promise.all([
				deps.history.get(input.timeZone, today),
				deps.catalog.list()
			]);
			if (!historyResult.ok) return err(historyResult.error);
			if (!catalogResult.ok) return err(catalogResult.error);

			const required = requiredFromTemplate(input.template);
			const demonstrated = demonstratedFromHistory(historyResult.value);
			const projected = projectCapacity(demonstrated, required, 1.0);
			const activeWeeks = historyResult.value.reduce(
				(max, e) => Math.max(max, e.activeWeeks),
				0
			);

			const assessment = assessGoal(required, demonstrated, projected, activeWeeks);

			const planResult = generateGoalPlan({
				goal: input.goal,
				days: input.days,
				startDay: input.startDay,
				goalDay: input.goalDay,
				timeZone: input.timeZone,
				demonstrated,
				required,
				workouts: input.workouts ?? catalogResult.value
			});

			return ok({
				assessment,
				sessions: planResult.sessions,
				emptySlots: planResult.emptySlots,
				appliedRules: planResult.appliedRules
			});
		} catch (error) {
			return err(`Goal plan preview failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
}

/**
 * Generate and save a goal-based plan atomically with its audit entry.
 * Uses the existing PlanRepository for atomic plan+audit writes.
 * Returns Result, never throws.
 */
export function GenerateGoalPlan(deps: {
	history: GoalHistoryReader;
	catalog: GoalWorkoutCatalog;
	plans: PlanRepository;
	clock: ClockPort;
}) {
	return async (input: GenerateGoalPlanInput & { template: GoalTemplate }): Promise<Result<ID>> => {
		try {
			const today = epochToCalendarDay(deps.clock.now(), input.timeZone);

			const [historyResult, catalogResult] = await Promise.all([
				deps.history.get(input.timeZone, today),
				deps.catalog.list()
			]);
			if (!historyResult.ok) return err(historyResult.error);
			if (!catalogResult.ok) return err(catalogResult.error);

			const required = requiredFromTemplate(input.template);
			const demonstrated = demonstratedFromHistory(historyResult.value);

			const planResult = generateGoalPlan({
				goal: input.goal,
				days: input.days,
				startDay: input.startDate,
				goalDay: input.goalDate,
				timeZone: input.timeZone,
				demonstrated,
				required,
				workouts: catalogResult.value
			});

			// Build the plan record. Goal-based plans carry optional fields;
			// plans without them are interpreted as legacy.
			const now = deps.clock.now();
			const plan = {
				id: input.id,
				goal: {
					id: `${input.id}-goal`,
					name: input.goalName,
					date: input.goalDate,
					priority: 'B' as const
				},
				startDate: input.startDate,
				generatedAt: now,
				revision: 1,
				phase: 'base' as const,
				periodization: 'linear' as const,
				volumeTier: 'medium' as const,
				availability: [],
				polarizationTargets: null,
				evidence: {
					asOf: today,
					sufficiency: 'limited' as const,
					ftpWatts: null,
					recentWeeklyMinutes: demonstrated.weeklyMinutes,
					recentWeeklyTss: null,
					longestSessionMinutes: demonstrated.longestSessionMinutes
				},
				confidence: 'low' as const,
				weeks: [],
				// Goal-based optional fields:
				planningMode: 'goal-directed' as const,
				dateFrame: 'local' as const,
				timeZone: input.timeZone,
				goalRequirements: input.goal,
				...(input.replaces && { replaces: input.replaces })
			};

			const audit = {
				id: `${input.id}-audit-1`,
				planId: input.id,
				planRevision: 1,
				at: new Date(now).toISOString(),
				kind: 'plan-generated' as const,
				appliedRules: planResult.appliedRules,
				sessionCount: planResult.sessions.length,
				emptySlotCount: planResult.emptySlots.length
			};

			const saveResult = await deps.plans.saveGenerated(plan as never, audit as never);
			if (!saveResult.ok) return err(saveResult.error);

			return ok(input.id);
		} catch (error) {
			return err(`Goal plan generation failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
}
