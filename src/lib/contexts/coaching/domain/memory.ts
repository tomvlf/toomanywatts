// SPDX-License-Identifier: Apache-2.0
/**
 * @file Simple stand-ins for storage and history, used by tests.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	AuditEntry,
	AdaptationEvidence,
	CoachDecisionAuditEntry,
	DoneActivity,
	GoalWarningAuditEntry,
	Plan,
	PlanAdaptedAuditEntry,
	PlanGeneratedAuditEntry,
	PlanImportedAuditEntry,
	PlanningEvidence,
	RecordingSummary,
	SessionReviewAuditEntry,
	WorkoutReference
} from './model';
import type {
	AdaptationEvidenceReader,
	DoneActivityReader,
	PlanningHistoryReader,
	PlanRepository,
	RecordingReader,
	WorkoutCatalog,
	WorkoutTitleReader
} from './ports';

/** Repository fake that isolates stored snapshots from callers and performs writes without yielding. */
export class MemoryPlanRepository implements PlanRepository {
	private plans = new Map<ID, Plan>();
	private audit: AuditEntry[] = [];

	/** Return a detached revision for planning or review, or null before the first save. */
	async get(id: ID): Promise<Result<Plan | null>> {
		return ok(structuredClone(this.plans.get(id) ?? null));
	}

	/** Match overview selection by generation time, then descending ID, regardless of later edits. */
	async getLatest(): Promise<Result<Plan | null>> {
		const latest = [...this.plans.values()].sort(
			(left, right) => right.generatedAt - left.generatedAt || compareIds(right.id, left.id)
		)[0];
		return ok(structuredClone(latest ?? null));
	}

	/** Reject duplicate IDs and mismatched audits before installing either half of a generation. */
	async saveGenerated(plan: Plan, audit: PlanGeneratedAuditEntry): Promise<Result<void>> {
		return this.insertNew(plan, audit);
	}

	/** Reject duplicate IDs and mismatched audits before installing either half of an import. */
	async saveImported(plan: Plan, audit: PlanImportedAuditEntry): Promise<Result<void>> {
		return this.insertNew(plan, audit);
	}

	/** Install a new plan and its audit together, rejecting duplicate IDs and foreign audits. */
	private insertNew(
		plan: Plan,
		audit: PlanGeneratedAuditEntry | PlanImportedAuditEntry
	): Result<void> {
		if (this.plans.has(plan.id)) return err(`Plan ${plan.id} already exists.`);
		if (audit.planId !== plan.id) return err('Audit entry does not belong to the plan.');
		this.plans.set(plan.id, structuredClone(plan));
		this.audit.push(structuredClone(audit));
		return ok(undefined);
	}

	/** Require an existing plan and tell the daily reader whether to publish a new decision. */
	async recordDecision(audit: CoachDecisionAuditEntry): Promise<Result<boolean>> {
		if (!this.plans.has(audit.planId)) return err(`Plan ${audit.planId} does not exist.`);
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	/** Append a standalone warning audit without writing the plan or advancing its revision. */
	async recordGoalWarnings(audit: GoalWarningAuditEntry): Promise<Result<boolean>> {
		const current = this.plans.get(audit.planId);
		if (!current) return err(`Plan ${audit.planId} does not exist.`);
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		if (current.planningMode !== 'goal-directed' || current.revision !== audit.planRevision)
			return err('Goal warnings must match the stored goal-directed plan revision.');
		if (
			audit.warnings.some(
				(warning) => warning.planId !== audit.planId || warning.planRevision !== audit.planRevision
			)
		)
			return err('Goal warnings must belong to the audited plan revision.');
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	/** Save the comparison of a ride with the plan, and the plan with it. */
	async recordSessionReview(
		audit: SessionReviewAuditEntry,
		plan: Plan,
		expectedRevision: number
	): Promise<Result<boolean>> {
		if (audit.planId !== plan.id || !validRevision(plan, expectedRevision))
			return err('Session review does not match the plan revision.');
		return this.saveRevision(plan, audit, expectedRevision, 'the session review');
	}

	/** Save a new version of the plan with its explanation, unless someone else was first. */
	private saveRevision(
		plan: Plan,
		audit: PlanAdaptedAuditEntry | SessionReviewAuditEntry,
		expectedRevision: number,
		action: string
	): Result<boolean> {
		const current = this.plans.get(plan.id);
		if (!current) return err(`Plan ${plan.id} does not exist.`);
		if (this.audit.some((entry) => entry.id === audit.id)) return ok(false);
		if (current.revision !== expectedRevision)
			return err(`Plan ${plan.id} changed before ${action} could be saved.`);
		this.plans.set(plan.id, structuredClone(plan));
		this.audit.push(structuredClone(audit));
		return ok(true);
	}

	/**
	 * Model the revision check used by adaptation. An audit may accompany a
	 * no-op or one revision advance; a known audit wins over a stale-write error.
	 */
	async saveAdapted(
		plan: Plan,
		audit: PlanAdaptedAuditEntry,
		expectedRevision: number
	): Promise<Result<boolean>> {
		if (
			audit.planId !== plan.id ||
			audit.fromRevision !== expectedRevision ||
			audit.toRevision !== plan.revision ||
			!validRevision(plan, expectedRevision)
		)
			return err('Adaptation audit does not match the plan revision.');
		return this.saveRevision(plan, audit, expectedRevision, 'adaptation');
	}

	/** Delete every plan and its record; answers how many plans there were. */
	async deleteAll(): Promise<Result<number>> {
		const deleted = this.plans.size;
		this.plans.clear();
		this.audit = [];
		return ok(deleted);
	}

	/** Copy only this plan's entries, retaining insertion order for history display. */
	async listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>> {
		return ok(structuredClone(this.audit.filter((entry) => entry.planId === planId)));
	}
}

/** Whether a plan is the expected version or the one right after it. */
function validRevision(plan: Plan, expectedRevision: number): boolean {
	return plan.revision === expectedRevision || plan.revision === expectedRevision + 1;
}

/** Break generation-time ties without relying on the host's locale. */
function compareIds(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}

/** Stand in for Analysis with evidence already scoped to the intended adaptation period. */
export const memoryAdaptationEvidenceReader = (
	evidence: AdaptationEvidence
): AdaptationEvidenceReader => ({
	/** Ignore range arguments and isolate each evaluation from mutations to earlier results. */
	async get() {
		return ok(structuredClone(evidence));
	}
});

/** Provide review metrics from fixtures rather than a live Analysis query. */
export const memoryRecordingReader = (items: readonly RecordingSummary[]): RecordingReader => ({
	/** Return a detached first match, preserving the port's null result for unknown IDs. */
	async get(id) {
		return ok(structuredClone(items.find((recording) => recording.id === id) ?? null));
	}
});

/** Stand in for Analysis's planning-history query with fixed snapshots or a read failure. */
export const memoryPlanningHistoryReader = (
	/** The history to give, or an error. */
	history: readonly PlanningEvidence[] | Readonly<{ error: string }>
): PlanningHistoryReader => ({
	/** Detach each read so callers cannot edit the fixture through a returned snapshot. */
	async get() {
		return 'error' in history ? err(history.error) : ok(structuredClone(history));
	}
});

/** Supply a repeatable candidate pool to generation and adaptation without a workout store. */
export const memoryWorkoutCatalog = (items: readonly WorkoutReference[]): WorkoutCatalog => ({
	/** Give each scheduling pass its own copy in the supplied catalog order. */
	async list() {
		return ok(structuredClone(items));
	}
});

/** Stand in for Analysis's activity list with fixed activities or a read failure. */
export const memoryDoneActivityReader = (
	/** The activities to give, or an error. */
	items: readonly DoneActivity[] | Readonly<{ error: string }>
): DoneActivityReader => ({
	/** Read the activities. */
	async list() {
		return 'error' in items ? err(items.error) : ok(structuredClone(items));
	}
});

/** Stand in for the Workouts catalog with fixed titles or a read failure. */
export const memoryWorkoutTitleReader = (
	/** The titles to give, or an error. */
	titles: ReadonlyMap<ID, string> | Readonly<{ error: string }>
): WorkoutTitleReader => ({
	/** Read the titles. */
	async list() {
		return 'error' in titles ? err(titles.error) : ok(new Map(titles));
	}
});
