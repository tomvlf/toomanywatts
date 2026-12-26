// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares a ride with what was planned.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type {
	AppliedRule,
	Plan,
	PlannedSession,
	RecordingSummary,
	SessionReview,
	SessionReviewAuditEntry
} from '../model';
import type { ID } from '$lib/shared-kernel/types';
import { isOpen } from './session-match';
import { durationDeviation } from './session-duration';
import { comparable, method } from './sport-load';

/** Keep an unknown measurement distinct from a recorded zero in the saved explanation. */
const format = (value: number | null): string => (value === null ? '--' : `${value}`);
/** Mark excess over the prescription explicitly while leaving zero unsigned. */
const signed = (value: number | null): string =>
	value === null ? '--' : `${value > 0 ? '+' : ''}${value}`;

/** How a recording came to belong to its planned session. */
export type SessionMatch = 'linked' | 'same-day';

/** The review, its audit entry and the plan with the session closed when it was still open. */
export type BuiltReview = Readonly<{
	/** The comparison. */
	review: SessionReview;
	/** The entry for the coach's record. */
	audit: SessionReviewAuditEntry;
	/** The plan after it. */
	plan: Plan;
}>;

/**
 * Compare one recording with its planned session: duration and load deltas (no TSS delta
 * across load methods, missing load never zero), the duration deviation rule and, when the
 * session was still open, its completion. `match` says why the two belong together: the
 * cockpit linked them, or the coach paired them by day and sport. Future sessions are unchanged.
 */
export function buildSessionReview(
	plan: Plan,
	plannedSession: PlannedSession,
	recording: RecordingSummary,
	at: number,
	match: SessionMatch
): BuiltReview {
	// Duration remains comparable even when different load methods preclude a TSS delta.
	const minutesDelta =
		recording.durationMinutes === null ? null : recording.durationMinutes - plannedSession.minutes;
	const tssDelta =
		!comparable(recording, plannedSession) ||
		recording.tss === null ||
		plannedSession.estimatedTss === null
			? null
			: recording.tss - plannedSession.estimatedTss;
	const appliedRules: AppliedRule[] = [
		match === 'linked'
			? {
					id: 'planned-session-match',
					explanation: `Recording ${recording.id} is explicitly linked to planned session ${plannedSession.id}.`
				}
			: {
					id: 'date-sport-match',
					explanation: `Recording ${recording.id} is the ${sportId(recording.sport)} activity on ${plannedSession.date}, the day of planned session ${plannedSession.id}, closest to its ${plannedSession.minutes} planned minutes.`
				},
		{
			id: 'duration-review',
			explanation:
				recording.durationMinutes === null
					? `Actual duration is unavailable (--); planned duration ${plannedSession.minutes} min; no difference can be calculated.`
					: `Actual duration ${format(recording.durationMinutes)} min; planned duration ${plannedSession.minutes} min; difference ${signed(minutesDelta)} min.`
		},
		{
			id: 'load-review',
			explanation:
				tssDelta === null
					? `TSS comparison is unavailable: load is missing or methods differ (actual: ${method(recording)}, planned: ${method(plannedSession)}); missing load is not treated as zero.`
					: `Actual ${method(recording)} ${format(recording.tss)}; planned ${method(plannedSession)} ${format(plannedSession.estimatedTss)}; difference ${signed(tssDelta)}.`
		}
	];
	const confidence =
		recording.durationMinutes !== null && tssDelta !== null ? plan.confidence : 'low';
	const deviation = durationDeviation(
		plannedSession.id,
		plannedSession.minutes,
		recording.durationMinutes
	);
	if (deviation) appliedRules.push(deviation);
	const completesSession = isOpen(plannedSession);
	if (plannedSession.missedBy === 'coverage')
		appliedRules.push({
			id: 'inferred-miss-completed',
			explanation:
				'This activity arrived after the coach had marked the session missed for lack of one, so the session is completed instead.'
		});
	if (completesSession) {
		appliedRules.push({
			id: match === 'linked' ? 'linked-session-completed' : 'matched-session-completed',
			explanation:
				match === 'linked'
					? 'The linked recording closes this planned session. Completion does not mean the prescribed duration or load was reached. Future sessions are unchanged.'
					: 'The matched recording closes this planned session. Completion does not mean the prescribed duration or load was reached. Future sessions are unchanged.'
		});
	}
	// Deduplicate event delivery across plan revisions, not distinct recordings of one session.
	const id = `${plan.id}:review:${plannedSession.id}:${recording.id}`;
	const review: SessionReview = {
		id,
		planId: plan.id,
		plannedSessionId: plannedSession.id,
		recordingId: recording.id,
		sport: sportId(recording.sport),
		loadMethod: method(recording),
		plannedLoadMethod: method(plannedSession),
		at,
		plannedMinutes: plannedSession.minutes,
		actualMinutes: recording.durationMinutes,
		minutesDelta,
		plannedTss: plannedSession.estimatedTss,
		actualTss: recording.tss,
		tssDelta,
		explanation: appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`).join('\n'),
		confidence,
		appliedRules
	};
	const updated: Plan = completesSession
		? {
				...plan,
				revision: plan.revision + 1,
				weeks: plan.weeks.map((week) =>
					week.sessions.includes(plannedSession)
						? {
								...week,
								sessions: week.sessions.map((session) =>
									session === plannedSession ? complete(session, recording.id, match) : session
								)
							}
						: week
				)
			}
		: plan;
	return { review, audit: { ...review, kind: 'session-reviewed' }, plan: updated };
}

/** The session, marked as done by this activity. */
function complete(
	session: PlannedSession,
	recordingId: ID,
	match: 'linked' | 'same-day'
): PlannedSession {
	const done = { ...session, status: 'completed' as const, completedBy: { recordingId, match } };
	// A session that was called missed is no longer missed.
	delete (done as { missedBy?: string }).missedBy;
	return done;
}
