import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	AuditEntry,
	AdaptationEvidence,
	CoachDecisionAuditEntry,
	Plan,
	PlanAdaptedAuditEntry,
	PlanGeneratedAuditEntry,
	RecordingSummary,
	SessionReviewAuditEntry,
	WorkoutReference
} from './model';
import type {
	AdaptationEvidenceReader,
	PlanRepository,
	RecordingReader,
	WorkoutCatalog
} from './ports';

export class MemoryPlanRepository implements PlanRepository {
	private plans = new Map<ID, Plan>();
	private audit: AuditEntry[] = [];

	async get(id: ID): Promise<Result<Plan | null>> {
		return ok(structuredClone(this.plans.get(id) ?? null));
	}

	async getLatest(): Promise<Result<Plan | null>> {
		const latest = [...this.plans.values()].sort(
			(left, right) =>
				right.generatedAt - left.generatedAt || compareIds(right.id, left.id)
		)[0];
		return ok(structuredClone(latest ?? null));
	}

	async saveGenerated(plan: Plan, audit: PlanGeneratedAuditEntry): Promise<Result<void>> {
		if (this.plans.has(plan.id)) return err(`Plan ${plan.id} already exists.`);
		if (audit.planId !== plan.id) return err('Audit entry does not belong to the plan.');
		const savedPlan = structuredClone(plan);
		const savedAudit = structuredClone(audit);
		this.plans.set(plan.id, savedPlan);
		this.audit.push(savedAudit);
		return ok(undefined);
	}

	async recordDecision(audit: CoachDecisionAuditEntry): Promise<Result<boolean>> {
		if (!this.plans.has(audit.planId)) return err(`Plan ${audit.planId} does not exist.`);
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	async recordSessionReview(audit: SessionReviewAuditEntry): Promise<Result<boolean>> {
		if (!this.plans.has(audit.planId)) return err(`Plan ${audit.planId} does not exist.`);
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	async saveAdapted(
		plan: Plan,
		audit: PlanAdaptedAuditEntry,
		expectedRevision: number
	): Promise<Result<boolean>> {
		const current = this.plans.get(plan.id);
		if (!current) return err(`Plan ${plan.id} does not exist.`);
		if (
			audit.planId !== plan.id ||
			audit.fromRevision !== expectedRevision ||
			audit.toRevision !== plan.revision ||
			(plan.revision !== expectedRevision && plan.revision !== expectedRevision + 1)
		)
			return err('Adaptation audit does not match the plan revision.');
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		if (current.revision !== expectedRevision)
			return err(`Plan ${plan.id} changed before adaptation could be saved.`);
		this.plans.set(plan.id, structuredClone(plan));
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	async listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>> {
		return ok(structuredClone(this.audit.filter((entry) => entry.planId === planId)));
	}
}

function compareIds(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}

export const memoryAdaptationEvidenceReader = (
	evidence: AdaptationEvidence
): AdaptationEvidenceReader => ({
	async get() {
		return ok(structuredClone(evidence));
	}
});

export const memoryRecordingReader = (items: readonly RecordingSummary[]): RecordingReader => ({
	async get(id) {
		return ok(structuredClone(items.find((recording) => recording.id === id) ?? null));
	}
});

export const memoryWorkoutCatalog = (items: readonly WorkoutReference[]): WorkoutCatalog => ({
	async list() {
		return ok(structuredClone(items));
	}
});
