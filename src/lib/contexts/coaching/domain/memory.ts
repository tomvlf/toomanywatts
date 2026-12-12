import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { AuditEntry, Plan, WorkoutReference } from './model';
import type { PlanRepository, WorkoutCatalog } from './ports';

export class MemoryPlanRepository implements PlanRepository {
	private plans = new Map<ID, Plan>();
	private audit: AuditEntry[] = [];

	async get(id: ID): Promise<Result<Plan | null>> {
		return ok(structuredClone(this.plans.get(id) ?? null));
	}

	async saveGenerated(plan: Plan, audit: AuditEntry): Promise<Result<void>> {
		if (this.plans.has(plan.id)) return err(`Plan ${plan.id} already exists.`);
		if (audit.planId !== plan.id) return err('Audit entry does not belong to the plan.');
		const savedPlan = structuredClone(plan);
		const savedAudit = structuredClone(audit);
		this.plans.set(plan.id, savedPlan);
		this.audit.push(savedAudit);
		return ok(undefined);
	}

	async listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>> {
		return ok(structuredClone(this.audit.filter((entry) => entry.planId === planId)));
	}
}

export const memoryWorkoutCatalog = (items: readonly WorkoutReference[]): WorkoutCatalog => ({
	async list() {
		return ok(structuredClone(items));
	}
});
