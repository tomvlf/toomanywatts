// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds which activity was meant for which planned session.
 */

import type { ID } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { DoneActivity, Plan, PlannedSession } from '../model';

/**
 * A session an activity can still complete: planned, or missed only because no activity had
 * arrived under the coverage statement. A miss the athlete confirmed stays missed.
 */
export const isOpen = (session: PlannedSession) =>
	session.status === 'planned' || (session.status === 'missed' && session.missedBy === 'coverage');

/** One planned session and the activity the coach pairs with it. */
export type SessionPair = Readonly<{ session: PlannedSession; activityId: ID }>;

/**
 * Pair open planned sessions with saved activities by day and sport: an activity on the
 * session's calendar day (the athlete's local day, as the Calendar shows it), in the same
 * sport, not simulated, not linked or paired already, and not a pair the athlete undid.
 * Several candidates on one day go to the closest duration to the planned minutes (an unknown
 * duration last), ties by session then activity ID, so the result never depends on order.
 * Each session takes at most one activity and each activity closes at most one session.
 */
export function pairSessions(
	plan: Plan,
	activities: readonly DoneActivity[],
	taken: ReadonlySet<ID>
): SessionPair[] {
	const rejected = new Set(
		(plan.rejectedMatches ?? []).map((pair) => `${pair.plannedSessionId}\u0000${pair.recordingId}`)
	);
	const open = plan.weeks.flatMap((week) => week.sessions).filter(isOpen);
	const candidates: { session: PlannedSession; activity: DoneActivity; gap: number }[] = [];
	for (const session of open)
		for (const activity of activities)
			if (
				!activity.simulated &&
				!taken.has(activity.id) &&
				activity.day === session.date &&
				sportId(activity.sport) === sportId(session.sport) &&
				!rejected.has(`${session.id}\u0000${activity.id}`)
			)
				candidates.push({
					session,
					activity,
					gap:
						activity.durationMinutes === null
							? Infinity
							: Math.abs(activity.durationMinutes - session.minutes)
				});
	candidates.sort(
		(a, b) =>
			a.gap - b.gap ||
			a.session.id.localeCompare(b.session.id) ||
			a.activity.id.localeCompare(b.activity.id)
	);
	const sessions = new Set<ID>();
	const used = new Set<ID>();
	const pairs: SessionPair[] = [];
	for (const { session, activity } of candidates) {
		if (sessions.has(session.id) || used.has(activity.id)) continue;
		sessions.add(session.id);
		used.add(activity.id);
		pairs.push({ session, activityId: activity.id });
	}
	return pairs;
}
