import type { AuditEntry, CoachDecision, Plan } from '../domain/model';
import { getSport, sportId, type LoadStrategy, type SportId } from '$lib/shared-kernel/sports';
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

export function sportLabel(sport?: SportId): string {
	const id = sportId(sport);
	const result = getSport(id);
	return result.ok ? result.value.label : id;
}

export function loadLabel(load?: LoadStrategy): string {
	return load === 'none' ? 'Training stress' : (load ?? 'TSS');
}
