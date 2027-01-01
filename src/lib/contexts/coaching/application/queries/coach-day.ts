// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out what the Coach page says about today.
 */

import { formatDate } from '$lib/shared-kernel/format';
import { sportId } from '$lib/shared-kernel/sports';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { AuditEntry, DoneActivity, PlannedSession } from '../../domain/model';
import { skippedByAthlete } from '../../domain/services/athlete-change';
import { planDay } from '../../domain/services/plan-day';
import { sportLabel, type CoachOverviewDto } from '../dto';
import {
	coachNote,
	whyThisDay,
	type CoachNote,
	type HeldCause,
	type WhyReason
} from './coach-note';
import type { RoadOverview } from './coach-road';
import type { GoalWarningsDto } from './goal-warnings';
import { daysUntil } from './coach-summary';
import { shiftDay } from './plan-calendar';
import { roadReport } from './road-report';

/**
 * What the Coach page says about today, derived from the saved plan, its audit and the saved
 * activities. Pure: the page supplies what it read and only shows the result.
 */

/** The day the Coach page shows, with everything it read for it. */
export type CoachDay = Readonly<{
	/** The plan and today's advice. */
	overview: CoachOverviewDto;
	/** The weeks as the page draws them. */
	road: RoadOverview;
	/** The saved activities. */
	activities: readonly DoneActivity[];
}>;

/** The athlete's last check-in and when it was given. */
export type DayCheckIn = Readonly<{
	/** When it was given, in Unix milliseconds. */
	at: number;
	/** The score for sleep; null when not given. */
	sleep: number | null;
	/** The score for tiredness; null when not given. */
	fatigue: number | null;
	/** The score for stress; null when not given. */
	stress: number | null;
	/** The score for sore muscles; null when not given. */
	soreness: number | null;
}>;

/** The name of a day of the week. */
const weekdayName = (day: string) => formatDate(day, 'weekday');

/** Today's planned sessions, whatever became of them. */
const todaysSessions = ({ overview }: CoachDay): readonly PlannedSession[] =>
	overview.plan.weeks
		.flatMap((week) => week.sessions)
		.filter((session) => session.date === overview.decision.date);

/** The sport today is about: today's session, or the plan's first sport on a day without one. */
export const todaysSport = (day: CoachDay) =>
	sportId((day.overview.decision.session ?? todaysSessions(day)[0])?.sport ?? day.road.sport);

/** Real activities of today's sport on earlier days. */
function earlier(day: CoachDay): readonly DoneActivity[] {
	const sport = todaysSport(day);
	return day.activities.filter(
		(activity) =>
			!activity.simulated &&
			sportId(activity.sport) === sport &&
			activity.day < day.overview.decision.date
	);
}
/** The latest day with an activity; null when there is none. */
const lastDay = (activities: readonly DoneActivity[]) =>
	activities.reduce<string | null>(
		(latest, { day }) => (latest === null || day > latest ? day : latest),
		null
	);

/** The one line under today's card. */
export function dayNote(
	day: CoachDay,
	state: Readonly<{
		/** The last check-in; null when there is none. */
		checkIn: DayCheckIn | null;
		/** Goal plans: the newest warning evaluation; other plans read their own audit. */
		goalWarnings: readonly GuardrailWarning[];
		/** Whether the checks could not run. */
		checksFailed: boolean;
		/** Why a ride could not be started, in words. */
		launchError: string;
	}>
): CoachNote | null {
	const { plan, decision, audit } = day.overview;
	const today = decision.date;
	const rides = earlier(day);
	const last = lastDay(rides);
	const answered = state.checkIn && planDay(plan, state.checkIn.at);
	const checkIn = answered?.ok && answered.value === today ? state.checkIn : null;
	const scores = checkIn && [checkIn.sleep, checkIn.fatigue, checkIn.stress, checkIn.soreness];
	return coachNote({
		state: day.road.card.state,
		sport: sportLabel(todaysSport(day)).toLowerCase(),
		launchError: state.launchError || undefined,
		held: heldCause(day),
		hardUnconfirmed: decision.appliedRules.some(({ id }) => id === 'goal-hard-session-warning'),
		daysSinceLast: last ? daysUntil(today, last) : null,
		hasAny: rides.length > 0,
		warnings:
			plan.planningMode === 'goal-directed' ? state.goalWarnings : firedToday(day.overview, audit),
		checkin: checkIn && {
			soreness: checkIn.soreness,
			wellness: scores!.every((value) => value !== null)
				? scores!.reduce<number>((sum, value) => sum + value!, 0)
				: null
		},
		checksFailed: state.checksFailed,
		daysUnknown: plan.availability.length === 0,
		checkedInToday: checkIn !== null
	});
}

/** The warnings of an evaluation of today; null when today has none yet, for an older one says nothing. */
export function warningsOfToday(
	{ plan, decision }: CoachOverviewDto,
	evaluation: GoalWarningsDto | null
): readonly GuardrailWarning[] | null {
	const checked = evaluation && planDay(plan, evaluation.checkedAt);
	return checked?.ok && checked.value === decision.date ? evaluation!.warnings : null;
}

/** The checks that fired in a run of today; an older run says nothing about today. */
function firedToday(
	{ plan, decision }: CoachOverviewDto,
	audit: readonly AuditEntry[]
): readonly GuardrailWarning[] {
	const report = roadReport(plan, audit);
	if (report.checkedAt === null) return [];
	const checked = planDay(plan, report.checkedAt);
	if (!checked.ok || checked.value !== decision.date) return [];
	return report.checks.flatMap((check) =>
		check.state === 'fired' && check.rule
			? [
					{
						id: check.id,
						ruleId: check.rule.id,
						status: 'warning' as const,
						explanation: check.rule.explanation,
						planId: plan.id,
						planRevision: plan.revision
					}
				]
			: []
	);
}

/** Why today's session is not offered, from the record rather than a guess. */
function heldCause(day: CoachDay): HeldCause {
	const session = todaysSessions(day).find(({ status }) => status !== 'completed');
	if (session?.status === 'missed')
		return { kind: 'missed', confirmed: !session.missedBy, skipped: skippedByAthlete(session) };
	if (session?.status === 'withheld') {
		const rule = session.appliedRules.findLast(({ id }) => id.startsWith('guardrail-'));
		return { kind: 'guardrail', ruleId: rule?.id ?? null };
	}
	return { kind: 'evidence' };
}

/** The reasons in "Why this day". */
export function dayReasons(day: CoachDay): readonly WhyReason[] {
	const { overview, road } = day;
	const { plan, decision, audit } = overview;
	const today = decision.date;
	const week = road.current === null ? null : road.weeks[road.current]!;
	const sessions = (week?.days ?? []).flatMap(({ date, session }) =>
		session ? [{ date, ...session }] : []
	);
	const session = sessions.find(({ date }) => date === today);
	const sport = todaysSport(day);
	const doneHard = plan.weeks
		.flatMap((item) => item.sessions)
		.filter(
			(item) =>
				item.date < today &&
				item.status === 'completed' &&
				item.intensity === 'hard' &&
				sportId(item.sport) === sport
		)
		.map(({ date }) => date)
		.sort()
		.at(-1);
	const rides = earlier(day);
	const recent = rides.flatMap(({ day: date, durationMinutes }) =>
		date >= shiftDay(today, -30) && durationMinutes !== null ? [durationMinutes] : []
	);
	const long = sessions.find(({ date, kind }) => date > today && kind === 'long');
	const changedToday = audit.some((entry) => {
		if (entry.kind !== 'plan-adapted' || entry.toRevision === entry.fromRevision) return false;
		const at = planDay(plan, entry.at);
		return at.ok && at.value === today && entry.changedSessionIds.some((id) => id !== session?.id);
	});
	return whyThisDay({
		state: road.card.state,
		sport: sportLabel(sport).toLowerCase(),
		weekNumber: (road.current ?? 0) + 1,
		hardInWeek: sessions.filter(({ kind }) => kind === 'hard').length,
		isHard: session?.kind === 'hard',
		isLong: session?.kind === 'long',
		daysSinceLastHard: doneHard ? daysUntil(today, doneHard) : null,
		plannedMinutes: session?.minutes ?? null,
		doneMinutes: session?.done ?? null,
		longest30Days: recent.length ? Math.max(...recent) : null,
		todayWeekday: weekdayName(today),
		yesterdayWasHard: doneHard === shiftDay(today, -1),
		longWeekday: long ? weekdayName(long.date) : null,
		lastDate: lastDay(rides),
		held: heldCause(day),
		planChanged: changedToday
	});
}
