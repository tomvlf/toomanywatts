// SPDX-License-Identifier: Apache-2.0
import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type {
	AuditEntry,
	CoachDecisionAuditEntry,
	DoneActivity,
	AdaptationEvidence,
	Plan,
	PlanAdaptedAuditEntry,
	PlanGeneratedAuditEntry,
	PlanningEvidence,
	RecordingSummary,
	SessionReviewAuditEntry,
	WorkoutReference
} from './model';

export type { ClockPort } from '$lib/shared-kernel/types';
export type Clock = ClockPort;

export interface PlanRepository {
	/** Read a saved revision by plan ID; null means absent, not a storage error. */
	get(id: ID): Promise<Result<Plan | null>>;
	/** Return the newest generated plan; break timestamp ties by descending ID. */
	getLatest(): Promise<Result<Plan | null>>;
	/** Create the plan and its audit entry atomically; reject an existing plan ID. */
	saveGenerated(plan: Plan, audit: PlanGeneratedAuditEntry): Promise<Result<void>>;
	/** Add a deterministic decision audit once; return false when it already exists. */
	recordDecision(audit: CoachDecisionAuditEntry): Promise<Result<boolean>>;
	/** Atomically save a matched review and any completion at the expected revision. */
	recordSessionReview(
		audit: SessionReviewAuditEntry,
		plan: Plan,
		expectedRevision: number
	): Promise<Result<boolean>>;
	/** Atomically replace the expected plan revision and append its adaptation audit; false means duplicate audit. */
	saveAdapted(
		plan: Plan,
		audit: PlanAdaptedAuditEntry,
		expectedRevision: number
	): Promise<Result<boolean>>;
	/** Return this plan's history across revisions for overview display and adaptation replay. */
	listAudit(planId: ID): Promise<Result<readonly AuditEntry[]>>;
}

export interface AdaptationEvidenceReader {
	/** Request guardrail evidence between inclusive epoch timestamps (ms), including coverage flags. */
	get(from: number, through: number): Promise<Result<AdaptationEvidence>>;
}

export interface RecordingReader {
	/** Resolve a saved recording ID to review metrics; null means Analysis has no such recording. */
	get(id: ID): Promise<Result<RecordingSummary | null>>;
}

export interface WorkoutCatalog {
	/** Supply whole-workout candidates for scheduling and substitutions without exposing workout steps. */
	list(): Promise<Result<readonly WorkoutReference[]>>;
}

export interface PlanningHistoryReader {
	/**
	 * Read each recorded sport's dated history snapshot. An absent sport has no entry,
	 * never a zeroed one; storage failures stay errors instead of becoming missing data.
	 */
	get(): Promise<Result<readonly PlanningEvidence[]>>;
}

export interface DoneActivityReader {
	/** Every saved activity with a calendar day; a read failure stays an error, never an empty list. */
	list(): Promise<Result<readonly DoneActivity[]>>;
}
