// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { Plan } from '../model';
import { addDays } from './dates';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Days after a session's own day before an absent activity counts: late imports get one. */
export const MISS_GRACE_DAYS = 2;

/**
 * Planned sessions an absent activity marks missed: still planned, on or after the first day
 * the athlete's recordings are complete, with their day and the following day over (`today`
 * is the athlete's local day), and without a saved review. Without a coverage day nothing is
 * missed: absence proves nothing when history may be incomplete. Sorted by ID.
 */
export function inferMissedSessions(
	plan: Plan,
	today: string,
	coveredFrom: string | null,
	reviewed: ReadonlySet<ID>
): ID[] {
	if (coveredFrom === null) return [];
	return plan.weeks
		.flatMap((week) => week.sessions)
		.filter(
			(session) =>
				session.status === 'planned' &&
				session.date >= coveredFrom &&
				addDays(session.date, MISS_GRACE_DAYS) <= today &&
				!reviewed.has(session.id)
		)
		.map((session) => session.id)
		.sort();
}
