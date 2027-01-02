// SPDX-License-Identifier: Apache-2.0
/**
 * @file Chooses the few words the coach says about a day.
 */

import type { GuardrailWarning } from '../../domain/goal-model';
import { formatDate, hours } from '$lib/shared-kernel/format';
import { coachWords } from '../words';

/**
 * Pure: the one line under today's card, and the reasons in "Why this day".
 * First match wins; missing values are never fabricated.
 */

/** How the line looks: a warning, quiet, or good news. */
export type NoteTone = 'warn' | 'muted' | 'ok';

/** The line below today's card. */
export type CoachNote = Readonly<{
	/** How it looks. */
	tone: NoteTone;
	/** The words. */
	text: string;
}>;

/** One reason in the panel "Why this day". */
export type WhyReason = Readonly<{
	/** The words. */
	text: string;
}>;

/** What kind of day it is. */
export type NoteState = 'ride' | 'done' | 'rest' | 'held' | 'not-started' | 'goal-day' | 'over';

/** Why today's planned session is not offered. */
export type HeldCause =
	/** The session was missed or skipped. */
	| Readonly<{ kind: 'missed'; confirmed: boolean; skipped: boolean }>
	/** One of the coach's checks held it back. */
	| Readonly<{ kind: 'guardrail'; ruleId: string | null }>
	/** Too little training was recorded to be sure. */
	| Readonly<{ kind: 'evidence' }>;

/** The two values of a check-in that a line can name. */
type CheckIn = Readonly<{ soreness: number | null; wellness: number | null }>;

/** The answer a check's line can name; null for every other check and when it was not given. */
const answered = (ruleId: string, checkin: CheckIn | null): number | null =>
	(ruleId === 'guardrail-soreness'
		? checkin?.soreness
		: ruleId === 'guardrail-hooper-load'
			? checkin?.wellness
			: null) ?? null;

/** The note under today's card. First match wins. */
export function coachNote(input: {
	/** What kind of day it is. */
	state: NoteState;
	/** The sport today is about, by its id. */
	sport: string;
	/** Launch or save failed message, if any. */
	launchError?: string;
	/** Why the planned session is not offered; only read in the held state. */
	held?: HeldCause;
	/** A goal plan offers its hard session without enough recorded training to confirm it. */
	hardUnconfirmed?: boolean;
	/** Days since the last activity of today's sport, if known. */
	daysSinceLast?: number | null;
	/** Whether any activity of today's sport is recorded. */
	hasAny?: boolean;
	/** Goal warnings with status "warning". */
	warnings?: readonly GuardrailWarning[];
	/** Today's check-in values. */
	checkin?: CheckIn | null;
	/** Whether the checks could not run. */
	checksFailed?: boolean;
	/** Whether the plan does not know the athlete's training days, as after an import. */
	daysUnknown?: boolean;
	/** Whether a check-in was done today and both checks ran. */
	checkedInToday?: boolean;
}): CoachNote | null {
	const { state, sport, launchError, held, daysSinceLast, hasAny, warnings, checksFailed } = input;
	const checkin = input.checkin ?? null;
	const words = coachWords();
	/** A note shown as a warning. */
	const warn = (text: string): CoachNote => ({ tone: 'warn', text });

	// 1. Launch or save failed.
	if (launchError) return warn(launchError);

	// 2. Held: the saved cause, never a guess.
	if (state === 'held' && held) {
		if (held.kind === 'missed')
			return {
				tone: 'muted',
				text: held.skipped
					? words.skipped(sport)
					: held.confirmed
						? words.marked_missed(sport)
						: words.counted_missed
			};
		if (held.kind === 'guardrail') {
			const line = held.ruleId ? words.check_lines[held.ruleId] : undefined;
			return warn(line ? line(answered(held.ruleId!, checkin)) : words.check_held(sport));
		}
		if (daysSinceLast != null && daysSinceLast > 7)
			return warn(words.none_for_days(sport, daysSinceLast));
		if (!hasAny) return warn(words.none_yet(sport));
		return warn(words.too_few(sport));
	}

	// 3. A check that fired, in rule order.
	const fired = warnings?.find(
		({ status, ruleId }) => status === 'warning' && words.check_lines[ruleId]
	);
	if (fired) return warn(words.check_lines[fired.ruleId]!(answered(fired.ruleId, checkin)));

	// 4. The checks could not run.
	if (checksFailed) return warn(words.checks_failed);

	// 5. A hard session the recorded training cannot confirm.
	if (state === 'ride' && input.hardUnconfirmed) return warn(words.hard_unconfirmed(sport));

	// 6. An imported plan stays as it is until the athlete chooses days again.
	if (input.daysUnknown && state !== 'over' && state !== 'goal-day')
		return {
			tone: 'muted',
			text: words.days_unknown
		};

	// 7. Checked in today, nothing fired.
	if (input.checkedInToday && checkin && (state === 'ride' || state === 'rest'))
		return { tone: 'ok', text: words.all_clear };

	return null;
}

/** The reasons in "Why this day", a plain list. Only lines whose numbers exist. */
export function whyThisDay(input: {
	/** What kind of day it is. */
	state: NoteState;
	/** The sport today is about, by its id. */
	sport: string;
	/** The current week number (1-based). */
	weekNumber: number;
	/** How many hard sessions the current week holds. */
	hardInWeek: number;
	/** Is today's session a hard one? */
	isHard: boolean;
	/** Is today's session the week's long one? A week has at most one. */
	isLong: boolean;
	/** Days since the last hard session was done, if known. */
	daysSinceLastHard?: number | null;
	/** Today's planned minutes, if any. */
	plannedMinutes?: number | null;
	/** Today's done minutes, if done. */
	doneMinutes?: number | null;
	/** Longest activity of this sport in the last 30 days, if known. */
	longest30Days?: number | null;
	/** Weekday name of today. */
	todayWeekday?: string;
	/** Was yesterday's hard session done? */
	yesterdayWasHard?: boolean;
	/** Weekday of the long session still to come this week, if any. */
	longWeekday?: string | null;
	/** Day of the last activity of this sport, if known. */
	lastDate?: string | null;
	/** Why the planned session is not offered; only read in the held state. */
	held?: HeldCause;
	/** Whether the plan changed today, beyond today's own session. */
	planChanged: boolean;
}): WhyReason[] {
	const { state, sport, weekNumber, plannedMinutes, doneMinutes, longest30Days } = input;
	const reasons: string[] = [];
	const words = coachWords();

	if (state === 'ride') {
		if (input.isHard) reasons.push(words.why_hard(weekNumber, input.hardInWeek, sport));
		else if (input.isLong) reasons.push(words.why_long(weekNumber, sport));
		if (input.daysSinceLastHard != null)
			reasons.push(words.last_hard(sport, input.daysSinceLastHard));
		if (plannedMinutes != null && longest30Days != null && plannedMinutes <= longest30Days)
			reasons.push(words.within_longest(hours(plannedMinutes), sport, hours(longest30Days)));
	} else if (state === 'done') {
		if (plannedMinutes != null && doneMinutes != null)
			reasons.push(words.planned_done(hours(plannedMinutes), hours(doneMinutes)));
		if (!input.planChanged) reasons.push(words.rest_of_week);
	} else if (state === 'rest') {
		if (input.todayWeekday) reasons.push(words.none_on_day(sport, input.todayWeekday));
		if (input.yesterdayWasHard) reasons.push(words.yesterday_hard(sport));
		if (input.longWeekday) reasons.push(words.day_is_long(input.longWeekday, sport));
	} else if (state === 'held') {
		const held = input.held ?? { kind: 'evidence' };
		if (held.kind === 'missed')
			reasons.push(
				held.skipped
					? words.skipped(sport)
					: held.confirmed
						? words.marked_missed(sport)
						: words.not_in_time
			);
		else if (held.kind === 'guardrail')
			reasons.push((held.ruleId && words.held_reasons[held.ruleId]) || words.check_held(sport));
		else {
			if (input.lastDate)
				reasons.push(words.none_since(sport, formatDate(input.lastDate, 'dayLong')));
			reasons.push(words.no_hard_ones(sport));
		}
		if (!input.planChanged) reasons.push(words.plan_unchanged);
	}
	// not-started, goal-day, over: leave the row out.

	return reasons.map((text) => ({ text }));
}
