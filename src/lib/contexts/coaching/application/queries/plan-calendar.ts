// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { DoneActivity, GoalEvent, PlannedSession, Plan, PlanWeek } from '../../domain/model';
import { addedByAthlete, skippedByAthlete } from '../../domain/services/athlete-change';
import { dayKind, type SessionKind } from '../../domain/services/session-kind';
import { planDay } from '../../domain/services/plan-day';
import type { Clock, DoneActivityReader, PlanRepository } from '../../domain/ports';

/** One planned session as the calendar shows it; the workout itself stays a stable ID. */
export type PlanCalendarSession = Readonly<{
	id: ID;
	workoutId: ID;
	sport: SportId;
	loadMethod: LoadStrategy | null;
	minutes: number;
	estimatedTss: number | null;
	intensity: PlannedSession['intensity'];
	phase: PlannedSession['phase'];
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
	date: string;
	today: boolean;
	sessions: readonly PlanCalendarSession[];
	activities: readonly DoneActivity[];
	goal: GoalEvent | null;
	/** Planned sessions' time and load on this day. */
	planned: CalendarTotals;
	/** Done activities' time and load on this day, simulated ones excluded. */
	done: CalendarTotals;
}>;

/**
 * Known sums plus how many items had no value: a total is never presented as complete when
 * a measurement is missing, and null means nothing in the week was measured.
 */
export type CalendarTotals = Readonly<{
	count: number;
	minutes: number | null;
	minutesMissing: number;
	tss: number | null;
	tssMissing: number;
}>;

/** One calendar week, Monday to Sunday, with planned and done totals. */
export type PlanCalendarWeek = Readonly<{
	start: string;
	/** ISO 8601 week number of the Monday-to-Sunday week. */
	week: number;
	end: string;
	days: readonly PlanCalendarDay[];
	planned: CalendarTotals;
	/** Done activities, simulated ones excluded. */
	done: CalendarTotals;
	/** Session statuses the coach already keeps; no second compliance rule. */
	completed: number;
	missed: number;
	withheld: number;
}>;

/** The plan calendar for the Calendar page: its weeks, planned beside done. */
export type PlanCalendarDto = Readonly<{
	planId: ID | null;
	goal: GoalEvent | null;
	/** The plan's own day, the same day its recommendation uses. */
	today: string;
	/** The plan's first and last day; null without a plan. A change belongs inside them. */
	firstDay: string | null;
	lastDay: string | null;
	weeks: readonly PlanCalendarWeek[];
}>;

const DAY_MS = 86_400_000;
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const parseDay = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** The UTC day `days` after `day` (negative goes back), as `YYYY-MM-DD`. */
export const shiftDay = (day: string, days: number) => toDay(parseDay(day) + days * DAY_MS);
/** Monday of the day's week (UTC calendar arithmetic, host time zone independent). */
export const mondayOf = (day: string) =>
	shiftDay(day, -((new Date(parseDay(day)).getUTCDay() + 6) % 7));
/** ISO 8601 week number: the week holding the year's first Thursday is week 1. */
export function isoWeek(day: string): number {
	const thursday = shiftDay(mondayOf(day), 3);
	const january = Date.parse(`${thursday.slice(0, 4)}-01-01T00:00:00Z`);
	return Math.floor((parseDay(thursday) - january) / DAY_MS / 7) + 1;
}
const isDay = (value: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDay(value));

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

const plannedTotals = (items: readonly PlanCalendarSession[]) =>
	totals(items.map((s) => ({ minutes: s.minutes, tss: s.estimatedTss })));
const doneTotals = (items: readonly DoneActivity[]) =>
	totals(
		items
			.filter((activity) => !activity.simulated)
			.map((a) => ({ minutes: a.durationMinutes, tss: a.tss }))
	);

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
			sessions.set(session.date, [
				...(sessions.get(session.date) ?? []),
				toSession(session, week)
			]);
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
				planned: plannedTotals(daySessions),
				done: doneTotals(dayActivities)
			};
		});
		const planned = days.flatMap((day) => day.sessions);
		weeks.push({
			start,
			week: isoWeek(start),
			end: shiftDay(start, 6),
			days,
			planned: plannedTotals(planned),
			done: doneTotals(days.flatMap((day) => day.activities)),
			completed: planned.filter((s) => s.status === 'completed').length,
			missed: planned.filter((s) => s.status === 'missed').length,
			withheld: planned.filter((s) => s.status === 'withheld').length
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
			goal: latest.value?.goal ?? null,
			today,
			firstDay: latest.value?.weeks[0]?.startDate ?? null,
			lastDay: latest.value?.weeks.at(-1)?.endDate ?? null,
			weeks: buildPlanCalendar(latest.value, done.value, from, to, today)
		});
	};
