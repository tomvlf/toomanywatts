// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the coach needs from the outside: places for plans, and answers from other parts of the app.
 * Tests use simple stand-ins.
 */

import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type {
	AuditEntry,
	CoachDecisionAuditEntry,
	DoneActivity,
	AdaptationEvidence,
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

export type { ClockPort } from '$lib/shared-kernel/types';
/**
 * The current time, injected so plan dates, reviews and audits are deterministic in tests.
 * Same contract as the shared ClockPort; the alias keeps Coaching's use cases readable.
 */
export type Clock = ClockPort;

/**
 * Where plans and their audit trail live. Every plan use case reads or writes through it; the
 * capacity estimates do not. Production: the IndexedDB adapter in persistence (`plan.idb.ts`,
 * stores `coaching.plan` and `coaching.audit`); tests use the in-memory fake in `memory.ts`.
 * Writes that change a plan check `expectedRevision`, so a stale copy cannot overwrite a newer
 * one, and each change is saved together with the audit entry that explains it.
 */
export interface PlanRepository {
	/** Read a saved revision by plan ID; null means absent, not a storage error. */
	get(id: ID): Promise<Result<Plan | null>>;
	/** Return the newest generated plan; break timestamp ties by descending ID. */
	getLatest(): Promise<Result<Plan | null>>;
	/** Create the plan and its audit entry atomically; reject an existing plan ID. */
	saveGenerated(plan: Plan, audit: PlanGeneratedAuditEntry): Promise<Result<void>>;
	/** Create an imported plan and its audit entry atomically; reject an existing plan ID. */
	saveImported(plan: Plan, audit: PlanImportedAuditEntry): Promise<Result<void>>;
	/** Add a deterministic decision audit once; return false when it already exists. */
	recordDecision(audit: CoachDecisionAuditEntry): Promise<Result<boolean>>;
	/** Append warning results only; false means the same evaluation was already recorded. */
	recordGoalWarnings(audit: GoalWarningAuditEntry): Promise<Result<boolean>>;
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
	/** Delete every plan and its record; answers how many plans there were. */
	deleteAll(): Promise<Result<number>>;
}

/**
 * Wellness, coverage and load evidence for the guardrails that `AdaptAfterMissedSessions` runs.
 * Production: `acl/analysis-adaptation-evidence-reader.ts`, over Analysis's public query only.
 * Missing evidence stays marked as missing, so a guardrail reports it as unavailable.
 */
export interface AdaptationEvidenceReader {
	/** Request guardrail evidence between inclusive epoch timestamps (ms), including coverage flags. */
	get(from: number, through: number): Promise<Result<AdaptationEvidence>>;
}

/**
 * Look up a saved ride for `ReviewSession`, which matches it to the planned session after
 * SessionSaved. Production: `acl/analysis-recording-reader.ts`, over Analysis's public query.
 */
export interface RecordingReader {
	/** Resolve a saved recording ID to review metrics; null means Analysis has no such recording. */
	get(id: ID): Promise<Result<RecordingSummary | null>>;
}

/**
 * The workouts the planner may schedule: `GeneratePlan`, `ReplanFutureWeeks` and
 * `AdaptAfterMissedSessions` pick whole workouts from it by reference. Production:
 * `acl/workout-catalog-reader.ts` over the Workouts query, which leaves out unclassified items.
 */
export interface WorkoutCatalog {
	/** Supply whole-workout candidates for scheduling and substitutions without exposing workout steps. */
	list(): Promise<Result<readonly WorkoutReference[]>>;
}

/**
 * Recent training history per sport: the evidence snapshot a plan keeps to decide whether hard
 * sessions may go ahead. `RefreshPlanEvidence` rereads it into a saved plan, `ReplanFutureWeeks`
 * recalculates with it. Production: `acl/analysis-planning-history-reader.ts`.
 */
export interface PlanningHistoryReader {
	/**
	 * Read each recorded sport's dated history snapshot. An absent sport has no entry,
	 * never a zeroed one; storage failures stay errors instead of becoming missing data.
	 */
	get(): Promise<Result<readonly PlanningEvidence[]>>;
}

/**
 * What was actually done per day, so the plan calendar (`queries/plan-calendar.ts`) can show it
 * beside what was planned. Production: `acl/analysis-activity-reader.ts`.
 */
export interface DoneActivityReader {
	/** Every saved activity with a calendar day; a read failure stays an error, never an empty list. */
	list(): Promise<Result<readonly DoneActivity[]>>;
}

/**
 * Workout titles by stable ID, so the Coach page can name what the plan references. Production:
 * `acl/workout-title-reader.ts` over the Workouts catalog query.
 */
export interface WorkoutTitleReader {
	/** Every known title; a workout without one is absent and shows as `--`. */
	list(): Promise<Result<ReadonlyMap<ID, string>>>;
}
