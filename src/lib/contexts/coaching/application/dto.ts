// SPDX-License-Identifier: Apache-2.0
import type { AuditEntry, CoachDecision, Plan } from '../domain/model';
import { getSport, sportId, type LoadStrategy, type SportId } from '$lib/shared-kernel/sports';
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
 * Weekly minute ranges per volume tier. Re-exported for the create form's limits;
 * both ends are ceilings and honesty floors in the planner, not quotas.
 */
export { VOLUME_TIERS } from '../domain/services/season-planner';
export type { PlanPreviewDto, PlanPreviewWeek } from './use-cases/PreviewPlan';
export { resetToken } from '../domain/confirmation';

/**
 * The athlete explicitly chooses legacy or goal-based coaching before creating
 * a plan (GB 0.3 / GB 4.3). Legacy remains the rollout default; goal-based is
 * opt-in. Plans without a stored mode are interpreted as 'legacy'.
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
	GoalSessionRole,
	GoalTemplate,
	CapacityVector,
	GuardrailWarning
} from '../domain/goal-model';

/** Goal plan preview result, re-exported for the UI layer. */
export type { GoalPlanPreview, AssessGoalInput, PreviewGoalPlanInput } from './use-cases/GoalPlan';

/** Read model for the coach page; absence of a plan is represented outside this DTO. */
export type CoachOverviewDto = Readonly<{
	plan: Plan;
	decision: CoachDecision;
	audit: readonly AuditEntry[];
}>;

/** Resolve plan and recommendation labels, retaining the normalized ID for an unknown sport. */
export function sportLabel(sport?: SportId): string {
	const id = sportId(sport);
	const result = getSport(id);
	return result.ok ? result.value.label : id;
}

/** Display explicit methods by name without implying a TSS method when the coach chose none. */
export function loadLabel(load?: LoadStrategy): string {
	return load === 'none' ? 'Training stress' : (load ?? 'TSS');
}
