// SPDX-License-Identifier: Apache-2.0
/**
 * @file What pages and other parts of the app may know about the coach.
 */

import type { AuditEntry, CoachDecision, Plan } from '../domain/model';
import {
	getSport,
	sportId,
	sportName,
	type LoadStrategy,
	type SportId
} from '$lib/shared-kernel/sports';
export type {
	AppliedRule,
	AuditEntry,
	CoachDecision,
	GeneratePlanInput,
	GoalEvent,
	GoalWarningAuditEntry,
	Plan as PlanDto,
	PlanningEvidence
} from '../domain/model';
/**
 * Weekly minute ranges per volume tier. Re-exported for readers outside the domain;
 * both ends are ceilings and honesty floors in the planner, not quotas.
 */
export { VOLUME_TIERS } from '../domain/services/season-input';
export type { PlanPreviewDto } from './use-cases/PreviewPlan';
export type { PlanPreviewWeek, PreviewSession } from './queries/preview-week';
export type { SetupDay, SetupSeason } from './queries/setup-season';
/** The plan-sync projection the integrations ACL adapter reads; its structural mirror lives there. */
export type { PlanSyncDto, PlanSyncSession } from './queries/plan-sync';
/** The import command's input, re-exported so the integrations ACL adapter can map to it. */
export type { ImportPlanInput } from './use-cases/ImportPlan';
export { resetToken } from '../domain/confirmation';

/**
 * Which planner made a plan. The goal the athlete picks decides it (GB 4.3): an
 * event uses goal-directed planning, getting fitter without an event the legacy
 * season planner. Plans without a stored mode are interpreted as 'legacy'.
 * Defined in the domain model; re-exported here for the UI layer.
 */
export type { PlanningMode } from '../domain/goal-model';

/** Goal-based coaching types, re-exported for the UI layer (GB 4.3). */
export type {
	GoalRequirements,
	GoalAvailableDay,
	GoalAssessment,
	GoalGap,
	GoalPlannedSession,
	GoalRoute,
	GoalSessionRole,
	GoalTemplate,
	CapacityVector,
	GuardrailWarning
} from '../domain/goal-model';

/** What the coach says about a route of the athlete's own. */
export type { MissingForRoute, RouteEstimate } from './use-cases/EstimateRoute';

/** Goal plan request and preview, re-exported for the UI layer. */
export type {
	GoalPlanFormInput,
	GoalPlanPreview,
	AssessGoalInput,
	PreviewGoalPlanInput
} from './use-cases/GoalPlan';

/** Read model for the coach page; absence of a plan is represented outside this DTO. */
export type CoachOverviewDto = Readonly<{
	/** The plan. */
	plan: Plan;
	/** What the coach says about today. */
	decision: CoachDecision;
	/** The record of everything the coach decided, and why. */
	audit: readonly AuditEntry[];
}>;

/**
 * Resolve plan and recommendation labels, retaining the normalized ID for an unknown sport.
 * The name follows the active locale; a sport without its own word keeps its registry label.
 */
export function sportLabel(sport?: SportId): string {
	const id = sportId(sport);
	const result = getSport(id);
	return result.ok ? sportName(id, result.value.label) : id;
}

/** Display explicit methods by name without implying a TSS method when the coach chose none. */
export function loadLabel(load?: LoadStrategy): string {
	return load === 'none' ? 'Training stress' : (load ?? 'TSS');
}
