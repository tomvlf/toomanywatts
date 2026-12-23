// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { CoachDecision, DoneActivity, PlannedSession, Plan } from '../../domain/model';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { RoadDayKind, RoadWeek } from './coach-road';
import { daysUntil } from './coach-summary';
import { shiftDay } from './plan-calendar';

/**
 * Pure: the one line under today's ride, and the reasons in "Why this day".
 * First match wins; missing values are never fabricated.
 */

export type NoteTone = 'warn' | 'muted' | 'ok';

export type CoachNote = Readonly<{
	tone: NoteTone;
	text: string;
}>;

export type WhyReason = Readonly<{
	text: string;
}>;

const SORENESS_LIMIT = 6;
const WELLNESS_LIMIT = 21;

/** The note under today's card. First match wins. */
export function coachNote(input: {
	state: 'ride' | 'done' | 'rest' | 'held' | 'not-started' | 'goal-day' | 'over';
	/** Launch or save failed message, if any. */
	launchError?: string;
	/** The rule that withheld today's hard session. */
	withheldRule?: string;
	/** Days since the last ride of the withheld sport, if known. */
	daysSinceLastRide?: number | null;
	/** Whether any ride has ever been recorded. */
	hasAnyRide?: boolean;
	/** Goal warnings with status "warning". */
	warnings?: readonly GuardrailWarning[];
	/** Today's check-in values. */
	checkin?: { soreness: number | null; wellness: number | null } | null;
	/** Whether the checks could not run. */
	checksFailed?: boolean;
	/** Whether a check-in was done today and both checks ran. */
	checkedInToday?: boolean;
}): CoachNote | null {
	const {
		state,
		launchError,
		withheldRule,
		daysSinceLastRide,
		hasAnyRide,
		warnings,
		checkin,
		checksFailed,
		checkedInToday
	} = input;

	// 1. Launch or save failed.
	if (launchError) return { tone: 'warn', text: launchError };

	// 2. Held because of missing-or-limited-evidence.
	if (state === 'held' && withheldRule === 'missing-or-limited-evidence') {
		if (daysSinceLastRide !== null && daysSinceLastRide !== undefined && daysSinceLastRide > 7) {
			return {
				tone: 'warn',
				text: `No ride recorded for ${daysSinceLastRide} days, so no hard ride today.`
			};
		}
		if (!hasAnyRide) {
			return { tone: 'warn', text: 'No rides recorded yet, so no hard ride today.' };
		}
		return { tone: 'warn', text: 'Not enough recent rides for a hard ride today.' };
	}

	// 3. A check that fired, in rule order.
	const fired = warnings?.find((w) => w.status === 'warning');
	if (fired) {
		const lines: Record<string, (w: GuardrailWarning) => string> = {
			'guardrail-soreness': () =>
				`Soreness ${checkin?.soreness ?? '?'} of 7: keep today easy.`,
			'guardrail-hooper-load': () =>
				`Wellness score ${checkin?.wellness ?? '?'} of 28: keep today easy.`,
			'guardrail-hrv-below-baseline': () => 'HRV is below your usual: keep today easy.',
			'guardrail-yesterday-hard': () => 'Yesterday was harder than planned: keep today easy.',
			'guardrail-high-zone-time': () => 'Many hard minutes in 48 h: keep today easy.',
			'guardrail-high-session-rpe': () => 'A recent session felt very hard: keep today easy.',
			'guardrail-weekly-load-spike': () => 'Last week went well over plan.',
			'guardrail-polarization-breach': () => 'Few easy minutes in the last 7 days.',
			'guardrail-training-monotony': () => 'Your days are too much alike.',
			'guardrail-training-strain': () => 'Your days are too much alike.'
		};
		const makeLine = lines[fired.ruleId];
		if (makeLine) return { tone: 'warn', text: makeLine(fired) };
	}

	// 4. The checks could not run.
	if (checksFailed) return { tone: 'warn', text: "Couldn't run today's checks." };

	// 5. Checked in today, nothing fired.
	if (checkedInToday && checkin && !fired) {
		return { tone: 'ok', text: 'Nothing stands in the way today.' };
	}

	return null;
}

/** The reasons in "Why this day", a plain list. Only lines whose numbers exist. */
export function whyThisDay(input: {
	state: 'ride' | 'done' | 'rest' | 'held' | 'not-started' | 'goal-day' | 'over';
	/** The current week number (1-based). */
	weekNumber: number;
	/** How many hard/long rides are in the current week. */
	hardRidesInWeek: number;
	/** Is today's session the hard one? */
	isHardSession: boolean;
	/** Is today's session the long one? */
	isLongSession: boolean;
	/** Days since the last hard ride, if known. */
	daysSinceLastHard?: number | null;
	/** Today's planned minutes, if any. */
	plannedMinutes?: number | null;
	/** Today's ridden minutes, if done. */
	riddenMinutes?: number | null;
	/** Longest ride of the last 30 days, if known. */
	longest30Days?: number | null;
	/** Weekday name of today. */
	todayWeekday?: string;
	/** Was yesterday the hard ride? */
	yesterdayWasHard?: boolean;
	/** Is there a long ride coming up this week? */
	longThisWeek?: boolean;
	/** The long ride's weekday. */
	longWeekday?: string;
	/** Last ride date, if known. */
	lastRideDate?: string;
	/** Whether the plan has changed today. */
	planChanged?: boolean;
	/** The goal name and date. */
	goalName?: string;
	goalDate?: string;
	today: string;
}): WhyReason[] {
	const reasons: WhyReason[] = [];
	const {
		state,
		weekNumber,
		hardRidesInWeek,
		isHardSession,
		isLongSession,
		daysSinceLastHard,
		plannedMinutes,
		riddenMinutes,
		longest30Days,
		todayWeekday,
		yesterdayWasHard,
		longThisWeek,
		longWeekday,
		lastRideDate,
		planChanged,
		goalName,
		goalDate,
		today
	} = input;

	if (state === 'ride') {
		if (isHardSession) {
			if (hardRidesInWeek === 1) {
				reasons.push({ text: `Week ${weekNumber} has one hard ride, and this is it.` });
			} else {
				reasons.push({ text: `Week ${weekNumber} has ${hardRidesInWeek} hard rides.` });
			}
		} else if (isLongSession) {
			if (hardRidesInWeek === 1) {
				reasons.push({ text: `Week ${weekNumber} has one long ride, and this is it.` });
			} else {
				reasons.push({ text: `Week ${weekNumber} has ${hardRidesInWeek} long rides.` });
			}
		}
		if (daysSinceLastHard !== null && daysSinceLastHard !== undefined) {
			reasons.push({
				text: `Your last hard ride was ${daysSinceLastHard} ${daysSinceLastHard === 1 ? 'day' : 'days'} ago.`
			});
		}
		if (
			plannedMinutes != null &&
			longest30Days != null &&
			plannedMinutes <= longest30Days
		) {
			reasons.push({
				text: `${formatMinutes(plannedMinutes)} is within your longest ride of the last 30 days, ${formatMinutes(longest30Days)}.`
			});
		}
	} else if (state === 'done') {
		if (plannedMinutes != null && riddenMinutes != null) {
			reasons.push({
				text: `Planned ${formatMinutes(plannedMinutes)}, ridden ${formatMinutes(riddenMinutes)}.`
			});
		}
		if (!planChanged) {
			reasons.push({ text: 'The rest of the week stays as planned.' });
		}
	} else if (state === 'rest') {
		if (todayWeekday) {
			reasons.push({ text: `No ride planned on ${todayWeekday}.` });
		}
		const parts: string[] = [];
		if (yesterdayWasHard) parts.push('Yesterday was your hard ride.');
		if (longThisWeek && longWeekday) parts.push(`${longWeekday} is your long one.`);
		if (parts.length > 0) reasons.push({ text: parts.join(' ') });
	} else if (state === 'held') {
		if (lastRideDate) {
			reasons.push({ text: `No ride recorded since ${formatShortDate(lastRideDate)}.` });
		}
		reasons.push({ text: 'Without recent rides the coach gives no hard ones.' });
		if (!planChanged) {
			reasons.push({ text: 'Your plan has not changed.' });
		}
	}
	// not-started, goal-day, over: leave the row out.

	return reasons;
}

function formatMinutes(minutes: number): string {
	if (minutes < 60) return `${Math.round(minutes)} min`;
	const h = Math.floor(minutes / 60);
	const m = Math.round(minutes % 60);
	return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

function formatShortDate(date: string): string {
	return new Date(Date.parse(`${date}T00:00:00Z`)).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
}
