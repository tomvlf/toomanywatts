// SPDX-License-Identifier: Apache-2.0
/**
 * @file Chooses the few words the coach says about a day.
 */

import type { GuardrailWarning } from '../../domain/goal-model';
import { formatDate, hours } from '$lib/shared-kernel/format';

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

/** The note a fired check gives, by rule id. */
const CHECK_LINES: Readonly<Record<string, (checkin: CheckIn | null) => string>> = {
	'guardrail-soreness': (checkin) =>
		checkin?.soreness == null
			? 'You reported high soreness: keep today easy.'
			: `Soreness ${checkin.soreness} of 7: keep today easy.`,
	'guardrail-hooper-load': (checkin) =>
		checkin?.wellness == null
			? 'Your wellness score is high: keep today easy.'
			: `Wellness score ${checkin.wellness} of 28: keep today easy.`,
	'guardrail-hrv-below-baseline': () => 'HRV is below your usual: keep today easy.',
	'guardrail-yesterday-hard': () => 'Yesterday was harder than planned: keep today easy.',
	'guardrail-today-hard': () =>
		'Recent training was harder than planned: keep the next hard day easy.',
	'guardrail-high-zone-time': () => 'Many hard minutes in 48 h: keep the next hard day easy.',
	'guardrail-high-session-rpe': () =>
		'A recent session felt very hard: keep the next hard day easy.',
	'guardrail-weekly-load-spike': () => 'Last week went well over plan.',
	'guardrail-polarization-breach': () => 'Few easy minutes in the last 7 days.',
	'guardrail-training-monotony': () => 'Your days are too much alike.'
};

/** The reason "Why this day" gives for a session a check held back, by rule id. */
const HELD_REASONS: Readonly<Record<string, string>> = {
	'guardrail-soreness': 'You reported high soreness.',
	'guardrail-hooper-load': 'Your wellness score is high.',
	'guardrail-hrv-below-baseline': 'HRV is below your usual.',
	'guardrail-yesterday-hard': 'Yesterday was harder than planned.',
	'guardrail-today-hard': 'Recent training was harder than planned.',
	'guardrail-high-zone-time': 'You had many hard minutes in 48 h.',
	'guardrail-high-session-rpe': 'A recent session felt very hard.'
};

/** The note under today's card. First match wins. */
export function coachNote(input: {
	/** What kind of day it is. */
	state: NoteState;
	/** The sport today is about, as a word: "ride" or "run". */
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
					? `You skipped this ${sport}.`
					: held.confirmed
						? `You marked this ${sport} as missed.`
						: `Counted as missed.`
			};
		if (held.kind === 'guardrail') {
			const line = held.ruleId ? CHECK_LINES[held.ruleId] : undefined;
			return warn(line ? line(checkin) : `A check held this ${sport} back.`);
		}
		if (daysSinceLast != null && daysSinceLast > 7)
			return warn(`No ${sport} recorded for ${daysSinceLast} days, so no hard ${sport} today.`);
		if (!hasAny) return warn(`No ${sport}s recorded yet, so no hard ${sport} today.`);
		return warn(`Not enough recent ${sport}s for a hard ${sport} today.`);
	}

	// 3. A check that fired, in rule order.
	const line = warnings
		?.filter(({ status }) => status === 'warning')
		.map(({ ruleId }) => CHECK_LINES[ruleId])
		.find(Boolean);
	if (line) return warn(line(checkin));

	// 4. The checks could not run.
	if (checksFailed) return warn("Couldn't run today's checks.");

	// 5. A hard session the recorded training cannot confirm.
	if (state === 'ride' && input.hardUnconfirmed)
		return warn(`Little recent training recorded: take this ${sport} with care.`);

	// 6. An imported plan stays as it is until the athlete chooses days again.
	if (input.daysUnknown && state !== 'over' && state !== 'goal-day')
		return {
			tone: 'muted',
			text: 'This plan came without your training days. Choose them under Change goal or days, so it can follow your training.'
		};

	// 7. Checked in today, nothing fired.
	if (input.checkedInToday && checkin && (state === 'ride' || state === 'rest'))
		return { tone: 'ok', text: 'Nothing stands in the way today.' };

	return null;
}

/** The reasons in "Why this day", a plain list. Only lines whose numbers exist. */
export function whyThisDay(input: {
	/** What kind of day it is. */
	state: NoteState;
	/** The sport today is about, as a word: "ride" or "run". */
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

	if (state === 'ride') {
		if (input.isHard)
			reasons.push(
				input.hardInWeek === 1
					? `Week ${weekNumber} has one hard ${sport}, and this is it.`
					: `Week ${weekNumber} has ${input.hardInWeek} hard ${sport}s.`
			);
		else if (input.isLong)
			reasons.push(`Week ${weekNumber} has one long ${sport}, and this is it.`);
		if (input.daysSinceLastHard != null)
			reasons.push(
				`Your last hard ${sport} was ${input.daysSinceLastHard} ${input.daysSinceLastHard === 1 ? 'day' : 'days'} ago.`
			);
		if (plannedMinutes != null && longest30Days != null && plannedMinutes <= longest30Days)
			reasons.push(
				`${hours(plannedMinutes)} is within your longest ${sport} of the last 30 days, ${hours(longest30Days)}.`
			);
	} else if (state === 'done') {
		if (plannedMinutes != null && doneMinutes != null)
			reasons.push(`Planned ${hours(plannedMinutes)}, done ${hours(doneMinutes)}.`);
		if (!input.planChanged) reasons.push('The rest of the week stays as planned.');
	} else if (state === 'rest') {
		if (input.todayWeekday) reasons.push(`No ${sport} planned on ${input.todayWeekday}.`);
		if (input.yesterdayWasHard) reasons.push(`Yesterday was your hard ${sport}.`);
		if (input.longWeekday) reasons.push(`${input.longWeekday} is your long ${sport}.`);
	} else if (state === 'held') {
		const held = input.held ?? { kind: 'evidence' };
		if (held.kind === 'missed')
			reasons.push(
				held.skipped
					? `You skipped this ${sport}.`
					: held.confirmed
						? `You marked this ${sport} as missed.`
						: 'It was not recorded in time.'
			);
		else if (held.kind === 'guardrail')
			reasons.push(
				(held.ruleId && HELD_REASONS[held.ruleId]) || `A check held this ${sport} back.`
			);
		else {
			if (input.lastDate)
				reasons.push(`No ${sport} recorded since ${formatDate(input.lastDate, 'dayLong')}.`);
			reasons.push(`Without enough recent ${sport}s the coach gives no hard ones.`);
		}
		if (!input.planChanged) reasons.push('The rest of your plan has not changed.');
	}
	// not-started, goal-day, over: leave the row out.

	return reasons.map((text) => ({ text }));
}
