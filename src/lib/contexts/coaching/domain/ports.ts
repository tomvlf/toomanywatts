import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type {
	AuditEntry,
	CoachDecisionAuditEntry,
	AdaptationEvidence,
	Plan,
	PlanAdaptedAuditEntry,
	PlanGeneratedAuditEntry,
	RecordingSummary,
	SessionReviewAuditEntry,
	WorkoutReference
} from './model';

export type { ClockPort } from '$lib/shared-kernel/types';
export type Clock = ClockPort;

export interface PlanRepository {
	get(id: ID): Promise<Result<Plan | null>>;
	/** Return the newest generated plan; break timestamp ties by descending ID. */
	getLatest(): Promise<Result<Plan | null>>;
	/** Create the plan and its audit entry atomically; reject an existing plan ID. */
	saveGenerated(plan: Plan, audit: PlanGeneratedAuditEntry): Promise<Result<void>>;
	/** Add a deterministic decision audit once; return false when it already exists. */
	recordDecision(audit: CoachDecisionAuditEntry): Promise<Result<boolean>>;
	/** Add a matched session review once; return false when it already exists. */
	recordSessionReview(audit: SessionReviewAuditEntry): Promise<Result<boolean>>;
	/** Atomically replace the expected plan revision and append its adaptation audit; false means duplicate audit. */
	saveAdapted(
		plan: Plan,
		audit: PlanAdaptedAuditEntry,
		expectedRevision: number
	): Promise<Result<boolean>>;
	listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>>;
}

export interface AdaptationEvidenceReader {
	get(from: number, through: number): Promise<Result<AdaptationEvidence>>;
}

export interface RecordingReader {
	get(id: ID): Promise<Result<RecordingSummary | null>>;
}

export interface WorkoutCatalog {
	list(): Promise<Result<readonly WorkoutReference[]>>;
}
