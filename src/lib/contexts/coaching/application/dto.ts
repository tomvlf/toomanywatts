import type { AuditEntry, CoachDecision, Plan } from '../domain/model';
export type {
	AppliedRule,
	AuditEntry,
	CoachDecision,
	GeneratePlanInput,
	GoalEvent,
	Plan as PlanDto,
	PlanningEvidence
} from '../domain/model';

export type CoachOverviewDto = Readonly<{
	plan: Plan;
	decision: CoachDecision;
	audit: readonly AuditEntry[];
}>;
