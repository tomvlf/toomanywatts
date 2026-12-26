// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out a change that the chat suggests.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { AppliedRule, Plan, PlannedSession, PlanWeek, WorkoutReference } from '../model';
import { recalculateWeek } from './adaptive';
import { overriddenRules } from './advisor-overrides';
import { applyAthleteChange } from './athlete-change';

/**
 * One change the AI advisor suggests for a planned session: another catalog workout, another
 * day, or both; or leaving it out.
 */
export type AdvisorChange = Readonly<{
	/** The session to change. */
	sessionId: ID;
	/** The other workout; missing means it stays the same. */
	workoutId?: ID;
	/** The new day, YYYY-MM-DD. A workout already planned there takes this one's day. */
	to?: string;
	/** True leaves the session out. */
	skip?: boolean;
}>;

/** The changed weeks with what the audit, the preview and the undo need. */
export type AdvisorChangeResult = Readonly<{
	/** The weeks after the change. */
	weeks: readonly PlanWeek[];
	/** The sessions that changed. */
	changedSessionIds: readonly ID[];
	/** One line per change, for the audit. */
	lines: readonly string[];
	/** Coach rules the whole change goes past, compared with the plan as it was. */
	overridden: readonly AppliedRule[];
}>;

/** At most this many changed sessions in one revision, so one tool call cannot rewrite a season. */
export const MAX_REVISE_CHANGES = 10;

/** What is wrong with the request itself, before any plan is read. */
export function checkAdvisorChanges(changes: readonly AdvisorChange[]): Result<void> {
	if (!changes.length) return err('A revision needs at least one change.');
	if (changes.length > MAX_REVISE_CHANGES)
		return err(`At most ${MAX_REVISE_CHANGES} changes per revision.`);
	if (new Set(changes.map((change) => change.sessionId)).size !== changes.length)
		return err('One session can appear only once per revision.');
	for (const { sessionId, workoutId, to, skip } of changes) {
		if (skip && (workoutId !== undefined || to !== undefined))
			return err(`Session ${sessionId} is skipped, so it cannot also move or change.`);
		if (!skip && workoutId === undefined && to === undefined)
			return err(`Session ${sessionId} needs a workout, a day or a skip.`);
	}
	return ok(undefined);
}

/**
 * Work out the advisor's changes one after the other. Workout facts come from the catalog, never
 * from the model. Coach rules the result goes past are named, not enforced. Pure: the preview
 * and the save run this same function, so the athlete gets what they were shown.
 */
export function applyAdvisorChanges(
	plan: Plan,
	changes: readonly AdvisorChange[],
	today: string,
	workouts: readonly WorkoutReference[],
	explanation: string
): Result<AdvisorChangeResult> {
	const valid = checkAdvisorChanges(changes);
	if (!valid.ok) return valid;
	const byId = new Map(workouts.map((item) => [item.id, item]));
	const ownDay = new Map(
		plan.weeks.flatMap((week) => week.sessions).map((session) => [session.id, session.date])
	);
	let weeks = plan.weeks;
	const changed = new Set<ID>();
	const lines: string[] = [];
	/** Finds a session in the plan. */
	const find = (id: ID) => weeks.flatMap((week) => week.sessions).find((item) => item.id === id);
	/** Replace one session and rebuild the totals of its week. */
	const put = (next: PlannedSession) => {
		weeks = weeks.map((week) => {
			if (!week.sessions.some((item) => item.id === next.id)) return week;
			const sessions = week.sessions.map((item) => (item.id === next.id ? next : item));
			return recalculateWeek({ ...week, sessions }, sessions);
		});
	};

	for (const change of changes) {
		const session = find(change.sessionId);
		if (!session) return err(`Session ${change.sessionId} was not found in plan ${plan.id}.`);
		if (session.status !== 'planned')
			return err(
				`Session ${session.id} is ${session.status}; only planned sessions can be revised.`
			);
		if (session.date < today)
			return err(`Session ${session.id} is in the past; only today and later can be revised.`);
		changed.add(session.id);

		if (change.workoutId !== undefined) {
			if (session.workoutId === change.workoutId)
				return err(`Session ${session.id} already uses workout ${change.workoutId}.`);
			const workout = byId.get(change.workoutId);
			if (!workout) return err(`Workout ${change.workoutId} is not in the catalog.`);
			put({
				...session,
				workoutId: workout.id,
				minutes: workout.minutes,
				intensity: workout.intensity,
				estimatedTss: workout.estimatedTss,
				sport: workout.sport,
				loadMethod: workout.loadMethod
			});
			lines.push(
				`${session.date}: ${session.workoutId} became ${workout.id} (${workout.intensity}, ${workout.minutes} min).`
			);
		}

		if (change.to !== undefined || change.skip) {
			if (change.to === plan.goal.date) return err('That is the day of the goal.');
			// An earlier swap in this same call may already have brought it here.
			const there = session.date === change.to && ownDay.get(session.id) !== change.to;
			if (!there) {
				const moved = applyAthleteChange(
					{ ...plan, weeks },
					change.to === undefined
						? { kind: 'skip', sessionId: session.id }
						: { kind: 'move', sessionId: session.id, to: change.to },
					today
				);
				if (!moved.ok) return err(`Session ${session.id}: ${moved.error}`);
				weeks = moved.value.weeks;
				moved.value.changedSessionIds.forEach((id) => changed.add(id));
				lines.push(...moved.value.lines);
			}
		}

		const now = find(session.id)!;
		put({
			...now,
			appliedRules: [...now.appliedRules, { id: 'ai-revision', explanation }]
		});
	}
	const changedSessionIds = [...changed];
	return ok({
		weeks,
		changedSessionIds,
		lines,
		overridden: overriddenRules(plan, weeks, changedSessionIds)
	});
}
