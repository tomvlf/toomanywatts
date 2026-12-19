// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { AdaptationEvidenceReader, Clock, PlanRepository } from '../../domain/ports';
import { inferMissedSessions } from '../../domain/services/inferred-miss';
import type {
	AdaptAfterMissedSessionsInput,
	AdaptAfterMissedSessionsResult,
	AdaptationTrigger
} from './AdaptAfterMissedSessions';

const DAY = 86_400_000;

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
 */
export function InferMissedSessions(
	repo: PlanRepository,
	evidence: AdaptationEvidenceReader,
	adapt: Adapt,
	clock: Clock,
	localDay: (at: number) => string
) {
	return async (planId: ID): Promise<Result<AdaptAfterMissedSessionsResult | null>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load plan ${planId}: ${read.error}`);
		if (!read.value) return err(`Plan ${planId} was not found.`);
		const audit = await repo.listAudit(planId);
		if (!audit.ok) return err(`Cannot read the plan's reviews: ${audit.error}`);
		// Only the coverage start matters here, so a one-millisecond window is enough.
		const coverage = await evidence.get(at - 1, at);
		if (!coverage.ok) return err(`Cannot read your recording coverage: ${coverage.error}`);
		const since = coverage.value.recordingsCompleteFrom;
		// The first whole local day inside the coverage: a statement made mid-day covers from the next.
		const coveredFrom = typeof since === 'number' ? localDay(since + DAY - 1) : null;
		const reviewed = new Set(
			audit.value.flatMap((entry) =>
				entry.kind === 'session-reviewed' ? [entry.plannedSessionId] : []
			)
		);
		const ids = inferMissedSessions(read.value, localDay(at), coveredFrom, reviewed);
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
