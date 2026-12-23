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
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId } from '$lib/shared-kernel/sports';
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
import type { AuditSource, PlanningEvidence } from '../../domain/model';
import {
	assessGoal,
	demonstratedFromHistory,
	requiredFromTemplate
} from '../../domain/services/goal-assessment';
import { projectCapacity } from '../../domain/services/goal-trajectory';
import type { GoalPlanInput, GoalPlanResult } from '../../domain/services/goal-season-planner';
import type { GoalTemplate } from '../../domain/goal-model';
import { epochToCalendarDay } from '$lib/shared-kernel/calendar-core';
import { buildGoalPlanRecord, goalPlanWeeks } from './goal-plan-record';
import { previewWeek, type PlanPreviewWeek } from '../queries/preview-week';
import '../../domain/events';

/**
 * Runs the pure goal planner. Composition binds a worker so generation stays
 * off the main thread; without one the planner is loaded on demand and runs
 * synchronously (test environments). The planner reports invalid input as a
 * Result error, never a throw.
 */
export type GoalPlanRunner = (
	input: GoalPlanInput
) => Result<GoalPlanResult> | Promise<Result<GoalPlanResult>>;

/** The synchronous planner, imported on demand so the browser UI thread never parses it. */
const synchronousGoalPlan: GoalPlanRunner = async (input) =>
	(await import('../../domain/services/goal-season-planner')).generateGoalPlan(input);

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
			const demonstrated = demonstratedFromHistory(historyResult.value, input.goal.sport);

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

/**
 * What the plan setup asks for a goal: a template chosen explicitly by id, the
 * dates and the training days. The goal's sport comes from that template.
 */
export type GoalPlanFormInput = Readonly<{
	goalName: string;
	templateId: string;
	goal: GoalRequirements;
	startDate: string;
	goalDate: string;
	timeZone: string;
	days: readonly GoalAvailableDay[];
	/** The plan this one replaces; the old plan stays saved. */
	replaces?: ID;
	/** AI-authored plans record who asked; absent on the athlete's own setup. */
	source?: AuditSource;
}>;

/** Input for goal plan preview. */
export type PreviewGoalPlanInput = AssessGoalInput & {
	workouts?: readonly import('../../domain/goal-ports').GoalWorkoutReference[];
};

/** Preview result: assessment plus generated sessions (not saved). */
export type GoalPlanPreview = Readonly<{
	assessment: GoalAssessment;
	/** The weeks generation would save, in the same shape as a fitness plan's preview. */
	weeks: readonly PlanPreviewWeek[];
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
	runPlan?: GoalPlanRunner;
}) {
	return async (input: PreviewGoalPlanInput): Promise<Result<GoalPlanPreview>> => {
		try {
			const runPlan = deps.runPlan ?? synchronousGoalPlan;
			const today = epochToCalendarDay(deps.clock.now(), input.timeZone);

			const [historyResult, catalogResult] = await Promise.all([
				deps.history.get(input.timeZone, today),
				deps.catalog.list()
			]);
			if (!historyResult.ok) return err(historyResult.error);
			if (!catalogResult.ok) return err(catalogResult.error);

			const required = requiredFromTemplate(input.template);
			const demonstrated = demonstratedFromHistory(historyResult.value, input.goal.sport);
			const projected = projectCapacity(demonstrated, required, 1.0);
			const activeWeeks = historyResult.value.reduce(
				(max, e) => Math.max(max, e.activeWeeks),
				0
			);

			const assessment = assessGoal(required, demonstrated, projected, activeWeeks);

			const planResult = await runPlan({
				goal: input.goal,
				days: input.days,
				startDay: input.startDay,
				goalDay: input.goalDay,
				timeZone: input.timeZone,
				demonstrated,
				required,
				workouts: input.workouts ?? catalogResult.value,
				stages: input.template.stages
			});
			if (!planResult.ok) return err(`Goal plan preview failed: ${planResult.error}`);

			const { emptySlots } = planResult.value;
			const weeks = goalPlanWeeks(
				{
					id: 'preview',
					startDate: input.startDay,
					goalDate: input.goalDay,
					timeZone: input.timeZone
				},
				planResult.value
			).map((week, index) =>
				previewWeek(
					week,
					index,
					emptySlots.filter(({ date }) => date >= week.startDate && date <= week.endDate).length
				)
			);

			return ok({
				assessment,
				weeks,
				sessions: planResult.value.sessions,
				emptySlots: planResult.value.emptySlots,
				appliedRules: planResult.value.appliedRules
			});
		} catch (error) {
			return err(`Goal plan preview failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
}

/**
 * Generate and save a goal-based plan atomically with its audit entry.
 * Uses the existing PlanRepository for atomic plan+audit writes.
 * The prescribed sessions are stored in the plan's weeks, so the saved plan
 * shows what the preview showed. `PlanGenerated` is emitted only after the
 * atomic save succeeds. Returns Result, never throws.
 */
export function GenerateGoalPlan(deps: {
	history: GoalHistoryReader;
	catalog: GoalWorkoutCatalog;
	plans: PlanRepository;
	clock: ClockPort;
	bus: EventBus;
	runPlan?: GoalPlanRunner;
}) {
	return async (input: GenerateGoalPlanInput & { template: GoalTemplate }): Promise<Result<ID>> => {
		try {
			const runPlan = deps.runPlan ?? synchronousGoalPlan;
			// Fail fast on reuse; saveGenerated must still reject a concurrent create.
			const existing = await deps.plans.get(input.id);
			if (!existing.ok) return err(`Cannot load plan: ${existing.error}`);
			if (existing.value)
				return err(`Plan ${input.id} already exists; generation will not overwrite it.`);

			// One clock reading per generation, like legacy generation.
			const now = deps.clock.now();
			const today = epochToCalendarDay(now, input.timeZone);

			const [historyResult, catalogResult] = await Promise.all([
				deps.history.get(input.timeZone, today),
				deps.catalog.list()
			]);
			if (!historyResult.ok) return err(historyResult.error);
			if (!catalogResult.ok) return err(catalogResult.error);

			const required = requiredFromTemplate(input.template);
			const demonstrated = demonstratedFromHistory(historyResult.value, input.goal.sport);
			const activeWeeks = historyResult.value.reduce(
				(max, e) => Math.max(max, e.activeWeeks),
				0
			);
			const assessment = assessGoal(
				required,
				demonstrated,
				projectCapacity(demonstrated, required, 1.0),
				activeWeeks,
				[
					{
						id: 'goal-template-match',
						explanation: `Template '${input.template.name}' v${input.template.version} applied.`
					}
				]
			);

			const planResult = await runPlan({
				goal: input.goal,
				days: input.days,
				startDay: input.startDate,
				goalDay: input.goalDate,
				timeZone: input.timeZone,
				demonstrated,
				required,
				workouts: catalogResult.value,
				stages: input.template.stages
			});
			if (!planResult.ok) return err(`Goal plan generation failed: ${planResult.error}`);

			// The saved evidence describes the goal sport's own history; another
			// sport's history is never borrowed for it. Missing stays missing.
			const goalEntry = historyResult.value.find(
				(entry) => sportId(entry.sport) === sportId(input.goal.sport)
			);
			const evidence: PlanningEvidence = {
				sport: input.goal.sport,
				...(goalEntry ? { loadMethod: goalEntry.loadMethod } : {}),
				asOf: today,
				sufficiency: goalEntry ? 'limited' : 'missing',
				ftpWatts: null,
				recentWeeklyMinutes: goalEntry?.weeklyMinutes ?? null,
				recentWeeklyTss: goalEntry?.weeklyTss ?? null,
				longestSessionMinutes: goalEntry?.longestSessionMinutes ?? null
			};

			const { plan, audit } = buildGoalPlanRecord(input, planResult.value, assessment, evidence, now);
			const saveResult = await deps.plans.saveGenerated(plan, audit);
			if (!saveResult.ok) return err(`Cannot save plan and audit: ${saveResult.error}`);

			deps.bus.emit('PlanGenerated', { id: plan.id, revision: plan.revision, auditId: audit.id });
			return ok(input.id);
		} catch (error) {
			return err(`Goal plan generation failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
}
