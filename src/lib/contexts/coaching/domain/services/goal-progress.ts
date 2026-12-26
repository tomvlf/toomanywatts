// SPDX-License-Identifier: Apache-2.0
/**
 * @file Measures how well the athlete followed a goal plan.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type { CapacityVector } from '../goal-model';
import type { Plan } from '../model';
import { addDays, daysBetween } from './dates';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** The goal history window: a 56-day total is eight weekly averages. */
const WINDOW_DAYS = 56;
/** The values that are compared. */
const FIELDS = ['weeklyMinutes', 'longestSessionMinutes', 'intensityMinutes'] as const;

/** Where a goal plan's line started, and how much of the asked training was done since. */
export type GoalProgress = Readonly<{
	/** What the athlete could do when the plan started. */
	start: CapacityVector;
	/** 1 when the athlete did at least the minutes asked in the last 56 days, 0 for none. */
	followed: number;
}>;

/**
 * The capacity the plan started from. Plans saved before it was stored recover the weekly
 * minutes and longest session from their first week, and start intensity from nothing.
 */
export function goalStart(plan: Plan): CapacityVector {
	if (plan.goalStart) return plan.goalStart;
	if (plan.revision === 1 && plan.goalAssessment) return plan.goalAssessment.demonstrated;
	const first = plan.weeks[0];
	return {
		weeklyMinutes: first?.targetMinutes ?? null,
		longestSessionMinutes: first?.sessions.length
			? Math.max(...first.sessions.map((session) => session.minutes))
			: null,
		intensityMinutes: null,
		loadByMethod: []
	};
}

/**
 * How much of the asked training was done, in measured minutes. The 56-day average always
 * trails a plan that builds, so it is compared with what the same 56 days asked: the plan's
 * own sessions, and the starting level for the days before the plan. A session still open
 * today is not asked yet.
 */
export function goalProgress(
	plan: Plan,
	demonstrated: CapacityVector,
	today: string
): GoalProgress {
	const start = goalStart(plan);
	const from = addDays(today, 1 - WINDOW_DAYS);
	const sport = sportId(plan.goalRequirements?.sport);
	const asked = plan.weeks
		.flatMap((week) => week.sessions)
		.filter(
			(session) =>
				sportId(session.sport) === sport &&
				session.date >= from &&
				session.status !== 'withheld' &&
				(session.date < today || (session.date === today && session.status === 'completed'))
		)
		.reduce((sum, session) => sum + session.minutes, 0);
	const daysBefore = Math.max(0, Math.min(WINDOW_DAYS, daysBetween(from, plan.startDate)));
	const expected = asked + ((start.weeklyMinutes ?? 0) / 7) * daysBefore;
	const done = ((demonstrated.weeklyMinutes ?? 0) / 7) * WINDOW_DAYS;
	return { start, followed: expected > 0 ? Math.min(1, done / expected) : 1 };
}

/**
 * The capacity to plan on from: the demonstrated level, plus the share of the way up to the
 * plan's own line that the athlete earned by following it. Never below what is demonstrated.
 */
export function continuedCapacity(
	demonstrated: CapacityVector,
	line: CapacityVector,
	followed: number
): CapacityVector {
	const continued = { ...demonstrated };
	for (const field of FIELDS) {
		const shown = demonstrated[field] ?? 0;
		const planned = line[field];
		if (followed > 0 && planned !== null && planned > shown)
			continued[field] = Math.round(shown + (planned - shown) * followed);
	}
	return continued;
}
