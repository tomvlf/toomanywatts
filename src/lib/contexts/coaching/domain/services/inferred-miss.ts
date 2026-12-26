// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds sessions that were probably missed.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';
import type { AdaptationRecording, Plan } from '../model';
import { addDays } from './dates';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Days after a session's own day before an absent activity counts: late imports get one. */
export const MISS_GRACE_DAYS = 2;

/** The UTC plan-calendar day of a timestamp; plan dates are UTC labels. */
const utcDay = (at: number): string => new Date(at).toISOString().slice(0, 10);

/**
 * Planned sessions an absent activity marks missed: still planned, on or after the first day
 * the athlete's recordings are complete, with their day and the following day over (`today`
 * and `coveredFrom` are UTC plan-calendar days, the same frame `adaptPlan` validates in),
 * without a saved review, and with no recorded activity of the session's sport on the
 * session's day or its grace day. Without a coverage day nothing is missed: absence proves
 * nothing when history may be incomplete. Sorted by ID.
 */
export function inferMissedSessions(
	plan: Plan,
	today: string,
	coveredFrom: string | null,
	reviewed: ReadonlySet<ID>,
	recordings: readonly AdaptationRecording[]
): ID[] {
	if (coveredFrom === null) return [];
	return plan.weeks
		.flatMap((week) => week.sessions)
		.filter(
			(session) =>
				session.status === 'planned' &&
				session.date >= coveredFrom &&
				addDays(session.date, MISS_GRACE_DAYS) <= today &&
				!reviewed.has(session.id) &&
				!recordings.some(
					(recording) =>
						sportId(recording.sport) === sportId(session.sport) &&
						utcDay(recording.recordedAt) >= session.date &&
						utcDay(recording.recordedAt) <= addDays(session.date, MISS_GRACE_DAYS - 1)
				)
		)
		.map((session) => session.id)
		.sort();
}
