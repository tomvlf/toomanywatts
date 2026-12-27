// SPDX-License-Identifier: Apache-2.0
/**
 * @file Joins activities to the planned session of the same day and sport.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId } from '$lib/shared-kernel/sports';
import type { Plan, SessionReview } from '../../domain/model';
import type {
	Clock,
	DoneActivityReader,
	PlanRepository,
	RecordingReader
} from '../../domain/ports';
import { isOpen, pairSessions } from '../../domain/services/session-match';
import { buildSessionReview } from '../../domain/services/session-review';
import { invalidatedReviewIds } from '../../domain/services/review-history';
import '../../domain/events';

/** Whether a value is unknown, or a number of zero or more. */
const measured = (value: number | null) => value === null || (Number.isFinite(value) && value >= 0);

/**
 * Close a plan's open sessions with the activities done on their day: imported rides and runs
 * (Strava, Intervals.icu, a file) as well as anything the cockpit saved without a plan link.
 * Each pair gets the same review as a linked ride, with rule `date-sport-match`, saved with the
 * completion at the plan's revision; SessionReviewed follows each new review. A recording the
 * cockpit linked to a session is left to that link. Returns the reviews it saved.
 */
export function MatchActivitiesToPlan(
	repo: PlanRepository,
	activities: DoneActivityReader,
	recordings: RecordingReader,
	clock: Clock,
	bus: EventBus
) {
	return async (planId: ID): Promise<Result<SessionReview[]>> => {
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load plan ${planId}: ${read.error}`);
		if (!read.value) return err(`Plan ${planId} was not found.`);
		let plan: Plan = read.value;
		const audit = await repo.listAudit(planId);
		if (!audit.ok) return err(`Cannot read the plan's reviews: ${audit.error}`);
		// An undone pair frees its activity for another session that day.
		const undone = new Set(
			(plan.rejectedMatches ?? []).map(
				(pair) => `${pair.plannedSessionId}\u0000${pair.recordingId}`
			)
		);
		const invalidated = invalidatedReviewIds(audit.value);
		const taken = new Set<ID>(
			audit.value.flatMap((entry) =>
				entry.kind === 'session-reviewed' &&
				!invalidated.has(entry.id) &&
				!undone.has(`${entry.plannedSessionId}\u0000${entry.recordingId}`)
					? [entry.recordingId]
					: []
			)
		);
		for (const week of plan.weeks)
			for (const session of week.sessions)
				if (session.completedBy) taken.add(session.completedBy.recordingId);
		const done = await activities.list();
		if (!done.ok) return done;
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');

		const saved: SessionReview[] = [];
		for (const pair of pairSessions(plan, done.value, taken)) {
			const summary = await recordings.get(pair.activityId);
			if (!summary.ok) return err(`Cannot read activity ${pair.activityId}: ${summary.error}`);
			const recording = summary.value;
			if (
				!recording ||
				recording.plannedSessionId ||
				sportId(recording.sport) !== sportId(pair.session.sport) ||
				!measured(recording.durationMinutes) ||
				!measured(recording.tss)
			)
				continue;
			// Reviews raise the revision, so read the session from the plan as it is now.
			const session = plan.weeks
				.flatMap((week) => week.sessions)
				.find((item) => item.id === pair.session.id);
			if (!session || !isOpen(session)) continue;
			const built = buildSessionReview(plan, session, recording, at, 'same-day');
			const written = await repo.recordSessionReview(built.audit, built.plan, plan.revision);
			if (!written.ok) return err(`Cannot record session review: ${written.error}`);
			if (!written.value) continue;
			plan = built.plan;
			saved.push(built.review);
			bus.emit('SessionReviewed', {
				id: built.review.id,
				planId,
				plannedSessionId: session.id,
				recordingId: recording.id,
				auditId: built.audit.id
			});
		}
		return ok(saved);
	};
}
