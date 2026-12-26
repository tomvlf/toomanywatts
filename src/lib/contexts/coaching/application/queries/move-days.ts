// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out to which days a session can move, and what is good or bad about each.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { DoneActivity, PlannedSession, Plan } from '../../domain/model';
import type { Clock, DoneActivityReader, PlanRepository } from '../../domain/ports';
import { moveDays } from '../../domain/services/athlete-change';
import { daysBetween } from '../../domain/services/dates';
import { planDay } from '../../domain/services/plan-day';
import { dayKind } from '../../domain/services/session-kind';
import { sportLabel } from '../dto';
import type { ElsewhereItem } from './calendar-month';
import { kindLabel } from './coach-road';

export type { MoveDay } from '../../domain/services/athlete-change';

/** One day the Move sheet offers, with the words the sheet shows. */
export type MoveDayView = Readonly<{
	/** The day. */
	date: string;
	/** The planned session the move would swap with. */
	swapsWith: PlannedSession | null;
	/** "Free", "Swap with hard ride", or the name of what else is on the day. */
	hold: string;
	/** The first coach rule the move would go past, in a few words. */
	warning: string | null;
	/** Whether this is the best day. */
	best: boolean;
}>;

/** The words for the coach rule a move goes past; anything else is more than the coach planned. */
const WARNING_WORDS: Readonly<Record<string, string>> = {
	'hard-spacing': 'Two hard days in a row',
	'taper-integrity': 'Hard work close to the goal',
	'recovery-week': 'This is a recovery week',
	'session-spike-cap': 'Longer than you are used to',
	'ramp-rate': 'A big week'
};

/** The few words a change's message gives for the first coach rule it goes past. */
export const ruleWords = (rule: string): string =>
	WARNING_WORDS[rule] ?? 'More than your coach planned';

/** A session's name as the sheet says it: "hard ride". */
function sessionName(plan: Plan, session: PlannedSession): string {
	const week = plan.weeks.find(
		(item) => session.date >= item.startDate && session.date <= item.endDate
	);
	const kind = week ? dayKind(session, week) : session.intensity;
	return kindLabel(kind, session.sport ?? 'ride', sportLabel).toLowerCase();
}

/** What else is on a day, as one short name: a session, then an activity, then Intervals.icu. */
function contentName(
	plan: Plan,
	content: {
		/** The sessions on the day. */
		sessions: readonly PlannedSession[];
		/** The activities on the day. */
		activities: readonly DoneActivity[];
		/** What is planned there in Intervals.icu. */
		elsewhere: readonly ElsewhereItem[];
	}
): string | null {
	/** The items in a fixed order, so the same one always comes first. */
	const byKey = <T extends { id: string }>(items: readonly T[]) =>
		[...items].sort((a, b) => (a.id < b.id ? -1 : 1));
	const session = byKey(content.sessions)[0];
	if (session) return sessionName(plan, session);
	const activity = byKey(content.activities)[0];
	if (activity) return activity.name ?? sportLabel(activity.sport);
	return content.elsewhere[0]?.name ?? null;
}

/**
 * The days a workout can move to: the newest plan's own day, the domain's offered days, and
 * the words for what each day holds, the rule a move would go past, and the best day.
 * Best is the nearest day to the workout's own with nothing on it (no session, no activity,
 * no Intervals.icu workout) and no warning; the earlier one when two are equally near.
 */
export const MoveDays =
	(repo: PlanRepository, activities: DoneActivityReader, clock: Clock) =>
	async (
		planId: ID,
		sessionId: ID,
		elsewhere: readonly ElsewhereItem[] = []
	): Promise<Result<readonly MoveDayView[]>> => {
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load your plan: ${read.error}`);
		if (!read.value) return err('Your plan was not found.');
		const plan = read.value;
		const today = planDay(plan, clock.now());
		if (!today.ok) return err(`Cannot read your plan's day: ${today.error}`);
		const session = plan.weeks
			.flatMap((week) => week.sessions)
			.find((item) => item.id === sessionId);
		if (!session) return err('That workout is no longer in your plan.');
		const days = moveDays(plan, sessionId, today.value);
		if (!days.ok) return days;
		const done = await activities.list();
		if (!done.ok) return err(`Cannot read your saved activities: ${done.error}`);

		const sessions = plan.weeks.flatMap((week) => week.sessions);
		/** Everything that is on one day. */
		const onDay = (date: string) => ({
			sessions: sessions.filter((item) => item.date === date),
			activities: done.value.filter((item) => item.day === date && !item.simulated),
			elsewhere: elsewhere.filter((item) => item.day === date)
		});
		const views: MoveDayView[] = days.value.map((day) => {
			const content = onDay(day.date);
			return {
				date: day.date,
				swapsWith: day.swapsWith,
				hold: day.swapsWith
					? `Swap with ${sessionName(plan, day.swapsWith)}`
					: (contentName(plan, content) ?? 'Free'),
				warning: day.warning ? ruleWords(day.warning.id) : null,
				best: false
			};
		});
		// Days are offered in ascending date order, so a stable sort keeps the earlier
		// day first when two are equally near.
		const best = views
			.filter((view) => {
				const content = onDay(view.date);
				return (
					view.warning == null &&
					content.sessions.length === 0 &&
					content.activities.length === 0 &&
					content.elsewhere.length === 0
				);
			})
			.sort(
				(a, b) =>
					Math.abs(daysBetween(session.date, a.date)) - Math.abs(daysBetween(session.date, b.date))
			)[0];
		return ok(views.map((view) => ({ ...view, best: view.date === best?.date })));
	};
