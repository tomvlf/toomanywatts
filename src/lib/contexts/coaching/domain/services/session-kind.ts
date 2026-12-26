// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells whether a session counts as hard, long or easy.
 */

import type { PlannedSession, PlanWeek } from '../model';

/** The effort a planned session asks for: hard, long or easy. */
export type SessionKind = 'hard' | 'long' | 'easy';

/**
 * The LONG rule over any set of measured minutes: the longest one, and at least 1.25x the
 * next longest. Used for planned sessions and, on the calendar, for done activities.
 */
export function isLongAmong(minutes: number, others: readonly number[]): boolean {
	const next = [...others].sort((a, b) => b - a)[0] ?? 0;
	return minutes >= Math.max(1, next * 1.25);
}

/** The LONG rule: the week's longest session and at least 1.25x the next one. */
export function isLongSession(session: PlannedSession, week: PlanWeek): boolean {
	if (session.intensity === 'hard') return false;
	return isLongAmong(
		session.minutes,
		week.sessions.filter((s) => s.id !== session.id).map((s) => s.minutes)
	);
}

/** Determine the day kind: hard when intensity is hard; long when the LONG rule holds; else easy. */
export function dayKind(session: PlannedSession, week: PlanWeek): SessionKind {
	if (session.intensity === 'hard') return 'hard';
	if (isLongSession(session, week)) return 'long';
	return 'easy';
}
