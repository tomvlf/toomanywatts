// SPDX-License-Identifier: Apache-2.0
/**
 * @file Marks sessions as missed, but only for an athlete who said that everything they do is recorded.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { AdaptationEvidenceReader, Clock, PlanRepository } from '../../domain/ports';
import { dateTimestamp } from '../../domain/services/dates';
import { inferMissedSessions } from '../../domain/services/inferred-miss';
import type {
	AdaptAfterMissedSessionsInput,
	AdaptAfterMissedSessionsResult,
	AdaptationTrigger
} from './AdaptAfterMissedSessions';

/** One day in milliseconds. */
const DAY = 86_400_000;

/** Adjusts the plan after the misses. */
type Adapt = (
	input: AdaptAfterMissedSessionsInput,
	trigger?: AdaptationTrigger
) => Promise<Result<AdaptAfterMissedSessionsResult>>;

/**
 * Mark planned sessions missed when no activity arrived for them under the athlete's
 * recording-coverage statement, once their day and the next have ended. The marking runs
 * through the adaptation (rule `coverage-inferred-miss`), so guardrails, the audit and the
 * no-make-up rule apply as for a confirmed miss. Without a coverage statement nothing changes.
 * Returns the adaptation, or null when no session is due.
 *
 * All day comparisons use the plan's UTC calendar, the same frame `adaptPlan` validates
 * inferred misses in, so the two can never disagree about a session's day.
 */
export function InferMissedSessions(
	repo: PlanRepository,
	evidence: AdaptationEvidenceReader,
	adapt: Adapt,
	clock: Clock
) {
	return async (planId: ID): Promise<Result<AdaptAfterMissedSessionsResult | null>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load plan ${planId}: ${read.error}`);
		if (!read.value) return err(`Plan ${planId} was not found.`);
		if (read.value.planningMode === 'goal-directed')
			return err('InferMissedSessions does not apply to goal-directed plans; use AdaptGoalPlan.');
		const audit = await repo.listAudit(planId);
		if (!audit.ok) return err(`Cannot read the plan's reviews: ${audit.error}`);
		// Read from the plan's start so the no-activity check sees every recording that
		// could fall in a session's grace window; the coverage start travels with it.
		const from = dateTimestamp(read.value.startDate) ?? at - 1;
		const coverage = await evidence.get(from, at);
		if (!coverage.ok) return err(`Cannot read your recording coverage: ${coverage.error}`);
		const since = coverage.value.recordingsCompleteFrom;
		if (since !== null && since !== undefined && !Number.isFinite(since))
			return err('The recording coverage start is not a valid time.');
		// The first whole UTC day inside the coverage: a statement made mid-day covers
		// from the next. Plan days are UTC labels, so the day frame is UTC too.
		const coveredFrom =
			typeof since === 'number' ? new Date(since + DAY - 1).toISOString().slice(0, 10) : null;
		const reviewed = new Set(
			audit.value.flatMap((entry) =>
				entry.kind === 'session-reviewed' ? [entry.plannedSessionId] : []
			)
		);
		const today = new Date(at).toISOString().slice(0, 10);
		const ids = inferMissedSessions(
			read.value,
			today,
			coveredFrom,
			reviewed,
			coverage.value.recordings
		);
		if (!ids.length) return ok(null);
		return adapt(
			{ planId, missedSessionIds: [], inferredMissedSessionIds: ids },
			{
				evidenceId: `inferred-miss:${read.value.revision}:${ids.join('.')}`,
				explanation: `Coach found ${ids.length === 1 ? 'a session' : `${ids.length} sessions`} with no activity under your recording coverage.`
			}
		);
	};
}
