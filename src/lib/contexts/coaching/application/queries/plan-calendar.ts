// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts what was planned beside what was done, day by day and week by week.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { hours } from '$lib/shared-kernel/format';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { DoneActivity, GoalEvent, PlannedSession, Plan, PlanWeek } from '../../domain/model';
import { addedByAthlete, skippedByAthlete } from '../../domain/services/athlete-change';
import { dayKind, type SessionKind } from '../../domain/services/session-kind';
import { planDay } from '../../domain/services/plan-day';
import type { Clock, DoneActivityReader, PlanRepository } from '../../domain/ports';
import { coachWords } from '../words';

/** One planned session as the calendar shows it; the workout itself stays a stable ID. */
export type PlanCalendarSession = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** The workout to do. */
	workoutId: ID;
	/** The sport. */
	sport: SportId;
	/** How the load was worked out; null when unknown. */
	loadMethod: LoadStrategy | null;
	/** Planned minutes. */
	minutes: number;
	/** The training load it should give; null when unknown. */
	estimatedTss: number | null;
	/** Easy or hard. */
	intensity: PlannedSession['intensity'];
	/** The phase of the plan. */
	phase: PlannedSession['phase'];
	/** What became of it. */
	status: PlannedSession['status'];
	/** The coach paired this session with an activity done that day; the athlete may undo it. */
	autoMatched: boolean;
	/** The effort the session asks for: hard, long or easy. */
	kind: SessionKind;
	/** The recording that completed it; null when none was saved with it. */
	recordingId: ID | null;
	/** The day the coach planned it on, when the athlete moved it. */
	movedFrom: string | null;
	/** The athlete skipped it beforehand; saved as a confirmed miss. */
	skipped: boolean;
	/** The athlete added it; only such a session can be removed. */
	added: boolean;
}>;

/** One day of the plan calendar: what was planned, what was done and the goal on that day. */
export type PlanCalendarDay = Readonly<{
	/** The day. */
	date: string;
	/** Whether it is today. */
	today: boolean;
	/** The planned sessions. */
	sessions: readonly PlanCalendarSession[];
	/** The recorded activities. */
	activities: readonly DoneActivity[];
	/** The goal, when it is on this day. */
	goal: GoalEvent | null;
	/** Done activities' time and load on this day, simulated ones excluded. */
	done: CalendarTotals;
}>;

/**
 * Known sums plus how many items had no value: a total is never presented as complete when
 * a measurement is missing, and null means nothing in the week was measured.
 */
export type CalendarTotals = Readonly<{
	/** How many there are. */
	count: number;
	/** The minutes that are known; null when none are. */
	minutes: number | null;
	/** How many have no known minutes. */
	minutesMissing: number;
	/** The load that is known; null when none is. */
	tss: number | null;
	/** How many have no known load. */
	tssMissing: number;
}>;

/** One calendar week, Monday to Sunday, with planned and done totals. Home reads them. */
export type PlanCalendarWeek = Readonly<{
	/** Its Monday. */
	start: string;
	/** Its seven days. */
	days: readonly PlanCalendarDay[];
	/** What was planned. */
	planned: CalendarTotals;
	/** Done activities, simulated ones excluded. */
	done: CalendarTotals;
}>;

/** The plan calendar for the Calendar page: its weeks, planned beside done. */
export type PlanCalendarDto = Readonly<{
	/** The plan; null without one. */
	planId: ID | null;
	/** The plan's revision: a change names the one it was based on. Null without a plan. */
	revision: number | null;
	/** The goal; null without a plan. */
	goal: GoalEvent | null;
	/** The plan's own day, the same day its recommendation uses. */
	today: string;
	/** The plan's first and last day; null without a plan. A change belongs inside them. */
	firstDay: string | null;
	/** The last day of the plan. */
	lastDay: string | null;
	/** The weeks, in order. */
	weeks: readonly PlanCalendarWeek[];
}>;

/** One day in milliseconds. */
const DAY_MS = 86_400_000;
/** A moment as a day: 2026-12-31. */
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The start of a day as a moment. */
const parseDay = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** The UTC day `days` after `day` (negative goes back), as `YYYY-MM-DD`. */
export const shiftDay = (day: string, days: number) => toDay(parseDay(day) + days * DAY_MS);
/** Monday of the day's week (UTC calendar arithmetic, host time zone independent). */
export const mondayOf = (day: string) =>
	shiftDay(day, -((new Date(parseDay(day)).getUTCDay() + 6) % 7));
/** Whether a text is a real day. */
const isDay = (value: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDay(value));

/** Add up minutes and load, and count what is missing. */
function totals(items: readonly { minutes: number | null; tss: number | null }[]): CalendarTotals {
	let minutes: number | null = null;
	let tss: number | null = null;
	let minutesMissing = 0;
	let tssMissing = 0;
	for (const item of items) {
		if (item.minutes == null) minutesMissing++;
		else minutes = (minutes ?? 0) + item.minutes;
		if (item.tss == null) tssMissing++;
		else tss = (tss ?? 0) + item.tss;
	}
	return { count: items.length, minutes, minutesMissing, tss, tssMissing };
}

/** The totals of planned sessions. */
const plannedTotals = (items: readonly PlanCalendarSession[]) =>
	totals(items.map((s) => ({ minutes: s.minutes, tss: s.estimatedTss })));
/** The totals of real activities; those from the simulator do not count. */
const doneTotals = (items: readonly DoneActivity[]) =>
	totals(
		items
			.filter((activity) => !activity.simulated)
			.map((a) => ({ minutes: a.durationMinutes, tss: a.tss }))
	);

/** A session of the plan in the form the calendar shows. */
const toSession = (session: PlannedSession, week: PlanWeek): PlanCalendarSession => ({
	id: session.id,
	workoutId: session.workoutId,
	sport: session.sport ?? 'ride',
	loadMethod: session.loadMethod ?? null,
	minutes: session.minutes,
	estimatedTss: session.estimatedTss,
	intensity: session.intensity,
	phase: session.phase,
	status: session.status,
	autoMatched: session.status === 'completed' && session.completedBy?.match === 'same-day',
	kind: dayKind(session, week),
	recordingId: session.completedBy?.recordingId ?? null,
	movedFrom: session.movedFrom ?? null,
	skipped: skippedByAthlete(session),
	added: addedByAthlete(session)
});

/** A week's time in words: done, and of how much when something was planned. */
export function weekTime(week: PlanCalendarWeek): string {
	const done = hours(week.done.count ? week.done.minutes : 0);
	return week.planned.count ? coachWords().done_of(done, hours(week.planned.minutes)) : done;
}

/** Lay out whole Monday-to-Sunday weeks from one plan and the saved activities. Pure. */
export function buildPlanCalendar(
	plan: Plan | null,
	activities: readonly DoneActivity[],
	from: string,
	to: string,
	today: string
): PlanCalendarWeek[] {
	const sessions = new Map<string, PlanCalendarSession[]>();
	for (const week of plan?.weeks ?? [])
		for (const session of week.sessions)
			sessions.set(session.date, [...(sessions.get(session.date) ?? []), toSession(session, week)]);
	const done = new Map<string, DoneActivity[]>();
	for (const activity of activities)
		done.set(activity.day, [...(done.get(activity.day) ?? []), activity]);
	const weeks: PlanCalendarWeek[] = [];
	for (let start = mondayOf(from); start <= to; start = shiftDay(start, 7)) {
		const days = Array.from({ length: 7 }, (_, index): PlanCalendarDay => {
			const date = shiftDay(start, index);
			const daySessions = sessions.get(date) ?? [];
			const dayActivities = done.get(date) ?? [];
			return {
				date,
				today: date === today,
				sessions: daySessions,
				activities: dayActivities,
				goal: plan && plan.goal.date === date ? plan.goal : null,
				done: doneTotals(dayActivities)
			};
		});
		const planned = days.flatMap((day) => day.sessions);
		weeks.push({
			start,
			days,
			planned: plannedTotals(planned),
			done: doneTotals(days.flatMap((day) => day.activities))
		});
	}
	return weeks;
}

/**
 * The one read model behind the Calendar, Coach and Home pages, so they never disagree about
 * a session: the newest plan's sessions and the saved activities, per day and per week.
 * Without a plan the activities still show. Days are inclusive and extend to whole weeks.
 */
export const GetPlanCalendar =
	(repo: PlanRepository, activities: DoneActivityReader, clock: Clock) =>
	async (from: string, to: string): Promise<Result<PlanCalendarDto>> => {
		if (!isDay(from) || !isDay(to) || from > to)
			return err(`The calendar needs a start day on or before its end day (${from} to ${to}).`);
		if (parseDay(to) - parseDay(from) > 400 * DAY_MS)
			return err('The calendar shows at most a year at a time.');
		const latest = await repo.getLatest();
		if (!latest.ok) return err(`Cannot load the latest coaching plan: ${latest.error}`);
		const done = await activities.list();
		if (!done.ok) return err(`Cannot read your saved activities: ${done.error}`);
		// A plan with an unreadable time zone must not hide the activities, only move the marker.
		const now = clock.now();
		const day = latest.value && planDay(latest.value, now);
		const today = day?.ok ? day.value : toDay(now);
		return ok({
			planId: latest.value?.id ?? null,
			revision: latest.value?.revision ?? null,
			goal: latest.value?.goal ?? null,
			today,
			firstDay: latest.value?.weeks[0]?.startDate ?? null,
			lastDay: latest.value?.weeks.at(-1)?.endDate ?? null,
			weeks: buildPlanCalendar(latest.value, done.value, from, to, today)
		});
	};
