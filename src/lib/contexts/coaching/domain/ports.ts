import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { AuditEntry, Plan, WorkoutReference } from './model';

export type { ClockPort } from '$lib/shared-kernel/types';
export type Clock = ClockPort;

export interface PlanRepository {
	get(id: ID): Promise<Result<Plan | null>>;
	/** Create the plan and its audit entry atomically; reject an existing plan ID. */
	saveGenerated(plan: Plan, audit: AuditEntry): Promise<Result<void>>;
	listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>>;
}

export interface WorkoutCatalog {
	list(): Promise<Result<readonly WorkoutReference[]>>;
}
