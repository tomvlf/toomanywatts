// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out a change the athlete makes by hand. The athlete decides; the coach only warns.
 */

import type { ID, Result } from '$lib/shared-kernel/types';
import { err, ok } from '$lib/shared-kernel/types';
import type { AppliedRule, Plan, PlannedSession, PlanWeek, WorkoutReference } from '../model';
import { recalculateWeek } from './adaptive';
import { overriddenRules } from './advisor-overrides';
import { addDays, dateTimestamp, daysBetween } from './dates';
import { phaseOnDate } from './phase-policy';

/** What the athlete can do with a workout on the calendar. */
export type AthleteChange =
	/** Put a workout on another day. */
	| Readonly<{ kind: 'move'; sessionId: ID; to: string }>
	/** Leave a workout out. */
	| Readonly<{ kind: 'skip'; sessionId: ID }>
	/** Take back a skip. */
	| Readonly<{ kind: 'restore'; sessionId: ID }>
	/** `sessionId` is the new session's own ID. */
	| Readonly<{ kind: 'add'; sessionId: ID; workoutId: ID; date: string }>
	/** Only a workout the athlete added can be removed; the coach's own is skipped. */
	| Readonly<{ kind: 'remove'; sessionId: ID }>;

/** The changed weeks with what the audit and the undo need. */
export type AthleteChangeResult = Readonly<{
	/** The weeks after the change. */
	weeks: readonly PlanWeek[];
	/** The sessions that changed. */
	changedSessionIds: readonly ID[];
	/** The workout that took the moved one's day, if any. */
	swappedWith: PlannedSession | null;
	/** One line per changed session, for the audit. */
	lines: readonly string[];
	/** Coach rules the change goes past: a warning for the athlete, never a refusal. */
	overridden: readonly AppliedRule[];
	/** The change that takes this one back. */
	undo: AthleteChange;
}>;

/** One day a workout could move to. */
export type MoveDay = Readonly<{
	/** The day. */
	date: string;
	/** The planned workout it would swap with. */
	swapsWith: PlannedSession | null;
	/** The first coach rule the move would go past. */
	warning: AppliedRule | null;
}>;

/** Days offered in the Move sheet. */
export const MOVE_DAYS = 11;

/** Whether a certain rule is noted on a session. */
const has = (session: PlannedSession, id: string) =>
	session.appliedRules.some((rule) => rule.id === id);

/** The athlete added this session; it has no slot in the coach's own schedule. */
export const addedByAthlete = (session: PlannedSession): boolean => has(session, 'athlete-add');

/** The athlete said beforehand not to do it. Saved as a confirmed miss, so nothing makes it up. */
export const skippedByAthlete = (session: PlannedSession): boolean =>
	session.status === 'missed' && has(session, 'athlete-skip');

/** A session replanning must leave as saved, because the athlete or the advisor chose it. */
export const chosenByHand = (session: PlannedSession): boolean =>
	skippedByAthlete(session) ||
	(session.status === 'planned' &&
		(has(session, 'ai-revision') || has(session, 'athlete-move') || addedByAthlete(session)));

/**
 * Days whose own session now stands on another day. Session IDs are made from the date they
 * were planned on, so filling such a day again would give two sessions one ID.
 */
export const vacatedDays = (plan: Pick<Plan, 'weeks'>): ReadonlySet<string> =>
	new Set(plan.weeks.flatMap((week) => week.sessions).flatMap((item) => item.movedFrom ?? []));

/** The session without a certain rule. */
const drop = (session: PlannedSession, id: string): PlannedSession => ({
	...session,
	appliedRules: session.appliedRules.filter((rule) => rule.id !== id)
});

/** The same session on another day; back on its own day it is the coach's again. */
function onDay(plan: Plan, session: PlannedSession, date: string): PlannedSession {
	const { movedFrom: own = session.date, ...rest } = drop(session, 'athlete-move');
	const moved = { ...rest, date, phase: phaseOnDate(plan, date) };
	if (date === own) return moved;
	return {
		...moved,
		...(!addedByAthlete(session) && { movedFrom: own }),
		appliedRules: [
			...moved.appliedRules,
			{ id: 'athlete-move', explanation: `The athlete moved this from ${own} to ${date}.` }
		]
	};
}

/** Put sessions back in the weeks their dates fall in, and rebuild the totals of those weeks. */
export function rebuildWeeks(
	plan: Pick<Plan, 'weeks'>,
	sessions: readonly PlannedSession[]
): readonly PlanWeek[] {
	return plan.weeks.map((week) => {
		const own = sessions
			.filter((item) => item.date >= week.startDate && item.date <= week.endDate)
			.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
		const same =
			own.length === week.sessions.length && own.every((item) => week.sessions.includes(item));
		return same ? week : recalculateWeek({ ...week, sessions: own }, own);
	});
}

/**
 * Work out one change the athlete asks for. It refuses only what cannot be: a past day, a day
 * outside the plan, a session that is no longer open. Coach rules it goes past are named,
 * not enforced. Pure; the caller saves the next revision with its audit entry.
 */
export function applyAthleteChange(
	plan: Plan,
	change: AthleteChange,
	today: string,
	workout: WorkoutReference | null = null
): Result<AthleteChangeResult> {
	const all = plan.weeks.flatMap((week) => week.sessions);
	const found = all.find((item) => item.id === change.sessionId);
	/** Builds the answer: the new sessions, what changed, and how to undo it. */
	const finish = (
		sessions: readonly PlannedSession[],
		changedSessionIds: readonly ID[],
		lines: readonly string[],
		undo: AthleteChange,
		swappedWith: PlannedSession | null = null
	): Result<AthleteChangeResult> => {
		const weeks = rebuildWeeks(plan, sessions);
		return ok({
			weeks,
			changedSessionIds,
			swappedWith,
			lines,
			overridden: overriddenRules(plan, weeks, changedSessionIds),
			undo
		});
	};
	/** Why a day cannot be used, in words; null when it can. */
	const invalidDay = (date: string) =>
		dateTimestamp(date) === null
			? 'That is not a valid day.'
			: date < today
				? 'That day is over.'
				: plan.weeks.some((week) => date >= week.startDate && date <= week.endDate)
					? null
					: 'That day is outside your plan.';

	if (change.kind === 'add') {
		const day = invalidDay(change.date);
		if (day) return err(day);
		if (found) return err(`Session ${change.sessionId} already exists.`);
		if (!workout || workout.id !== change.workoutId)
			return err(`Workout ${change.workoutId} is not in the catalog.`);
		const added: PlannedSession = {
			id: change.sessionId,
			date: change.date,
			status: 'planned',
			phase: phaseOnDate(plan, change.date),
			workoutId: workout.id,
			minutes: workout.minutes,
			intensity: workout.intensity,
			estimatedTss: workout.estimatedTss,
			...(workout.sport && { sport: workout.sport }),
			...(workout.loadMethod && { loadMethod: workout.loadMethod }),
			appliedRules: [{ id: 'athlete-add', explanation: 'The athlete added this workout.' }]
		};
		return finish(
			[...all, added],
			[added.id],
			[`${added.date}: added ${added.workoutId} (${added.intensity}, ${added.minutes} min).`],
			{ kind: 'remove', sessionId: added.id }
		);
	}

	if (!found) return err('That workout is no longer in your plan.');
	const session = found;
	/** The list with this one session replaced. */
	const replace = (next: PlannedSession) => all.map((item) => (item === session ? next : item));
	if (session.date < today) return err('That day is over.');

	if (change.kind === 'restore') {
		if (!skippedByAthlete(session)) return err('Only a skipped workout can be put back.');
		return finish(
			replace({ ...drop(session, 'athlete-skip'), status: 'planned' }),
			[session.id],
			[`${session.date}: ${session.workoutId} put back.`],
			{ kind: 'skip', sessionId: session.id }
		);
	}
	if (session.status !== 'planned') return err('Only a planned workout can be changed.');

	if (change.kind === 'skip')
		return finish(
			replace({
				...session,
				status: 'missed',
				appliedRules: [
					...session.appliedRules,
					{
						id: 'athlete-skip',
						explanation: 'The athlete skipped this workout. Its load is not moved to another day.'
					}
				]
			}),
			[session.id],
			[`${session.date}: ${session.workoutId} skipped.`],
			{ kind: 'restore', sessionId: session.id }
		);

	if (change.kind === 'remove') {
		if (!addedByAthlete(session)) return err('Only a workout you added can be removed.');
		return finish(
			all.filter((item) => item !== session),
			[session.id],
			[`${session.date}: ${session.workoutId} removed.`],
			{ kind: 'add', sessionId: session.id, workoutId: session.workoutId, date: session.date }
		);
	}

	const day = invalidDay(change.to);
	if (day) return err(day);
	if (change.to === session.date) return err('The workout is already on that day.');
	const other = all.find((item) => item.date === change.to && item.status === 'planned') ?? null;
	return finish(
		all.map((item) =>
			item === session
				? onDay(plan, session, change.to)
				: item === other
					? onDay(plan, other, session.date)
					: item
		),
		[session.id, ...(other ? [other.id] : [])],
		[
			`${session.workoutId} moved from ${session.date} to ${change.to}.`,
			...(other ? [`${other.workoutId} moved from ${change.to} to ${session.date}.`] : [])
		],
		{ kind: 'move', sessionId: session.id, to: session.date },
		other
	);
}

/**
 * The days the Move sheet offers: eleven from today, or from the Monday of a workout more than
 * a week away, without its own day, the goal day and days outside the plan.
 */
export function moveDays(plan: Plan, sessionId: ID, today: string): Result<readonly MoveDay[]> {
	const session = plan.weeks.flatMap((week) => week.sessions).find((item) => item.id === sessionId);
	if (!session) return err('That workout is no longer in your plan.');
	const monday = addDays(
		session.date,
		-((new Date(`${session.date}T00:00:00Z`).getUTCDay() + 6) % 7)
	);
	const from = daysBetween(today, session.date) > 7 ? monday : today;
	const days: MoveDay[] = [];
	for (let index = 0; index < MOVE_DAYS; index++) {
		const date = addDays(from, index);
		if (date === session.date || date === plan.goal.date) continue;
		const moved = applyAthleteChange(plan, { kind: 'move', sessionId, to: date }, today);
		if (moved.ok)
			days.push({
				date,
				swapsWith: moved.value.swappedWith,
				warning: moved.value.overridden[0] ?? null
			});
	}
	return ok(days);
}
