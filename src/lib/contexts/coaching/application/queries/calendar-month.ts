// SPDX-License-Identifier: Apache-2.0
/**
 * @file Prepares one month for the Calendar page.
 */

import type { ID } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { DoneActivity } from '../../domain/model';
import { isLongAmong } from '../../domain/services/session-kind';
import { sportLabel } from '../dto';
import { kindLabel } from './coach-road';
import { formatDate, hours } from '$lib/shared-kernel/format';
import {
	mondayOf,
	shiftDay,
	type PlanCalendarDay,
	type PlanCalendarDto,
	type PlanCalendarSession,
	type PlanCalendarWeek
} from './plan-calendar';

/**
 * What the calendar page draws: one month as Monday-to-Sunday weeks, every day a set of
 * items. Pure: the read model and the Intervals.icu listings in, views out. `today` is the
 * plan's own day from the read model, never `new Date()`.
 */

/** One thing on a day. */
export type CalendarItem = Readonly<{
	/** Session ID, activity ID, or `intervals:<id>`: stable, for keyed blocks and view transitions. */
	key: string;
	/** What became of it. "Elsewhere" means it is planned in Intervals.icu. */
	state: 'done' | 'planned' | 'held' | 'open' | 'missed' | 'skipped' | 'elsewhere';
	/** How hard it is. */
	effort: 'easy' | 'long' | 'hard' | 'other';
	/** The sport. */
	sport: SportId;
	/** "Long ride"; an activity's own name; an Intervals.icu workout's name. */
	name: string;
	/** Done minutes when done, else planned; null when nobody measured them. */
	minutes: number | null;
	/** Planned minutes; null when it was not planned. */
	plannedMinutes: number | null;
	/** False for something the card lists but the grid does not draw. */
	drawn: boolean;
	/** The planned session; null when it was not planned. */
	session: PlanCalendarSession | null;
	/** The activity; null when nothing was recorded. */
	activityId: ID | null;
	/** Whether it came from the simulator. */
	simulated: boolean;
	/** An Intervals.icu workout's load; null everywhere else and when unknown. */
	load: number | null;
}>;

/** One day in the grid. */
export type CalendarDayView = Readonly<{
	/** The day. */
	date: string;
	/** Whether it belongs to the month on screen. */
	inMonth: boolean;
	/** Whether it is today. */
	today: boolean;
	/** The name of the goal on this day; null when there is none. */
	goal: string | null;
	/** What is on the day. */
	items: readonly CalendarItem[];
	/** The whole day in one sentence, for a screen reader. */
	spoken: string;
}>;

/** One row of the grid. */
export type CalendarWeekView = Readonly<{
	/** Its Monday. */
	start: string;
	/** Its seven days. */
	days: readonly CalendarDayView[];
	/** "1 h 02 of 5 h 45", for the line above the grid. */
	text: string;
	/** "5 h 45", for the week column; empty when the week holds nothing. */
	sum: string;
}>;

/** One Intervals.icu planned workout, read-only and never counted in a sum. */
export type ElsewhereItem = Readonly<{
	/** Its unique name there. */
	id: string;
	/** The day. */
	day: string;
	/** Its title. */
	name: string;
	/** The sport, in the website's words; null when unknown. */
	type: string | null;
	/** How long, in minutes; null when unknown. */
	minutes: number | null;
	/** Its Intervals.icu load; null when unknown. */
	load: number | null;
}>;

/** What became of a workout, in words for a screen reader. */
const STATE_WORD: Readonly<Record<CalendarItem['state'], string>> = {
	done: 'done',
	planned: 'planned',
	held: 'held back',
	open: 'not recorded',
	missed: 'not done',
	skipped: 'skipped',
	elsewhere: 'planned in Intervals.icu'
};

/** The order items stand in a day: done, planned, the rest, elsewhere; then by key. */
const GROUP = (state: CalendarItem['state']): number =>
	state === 'done' ? 0 : state === 'planned' ? 1 : state === 'elsewhere' ? 3 : 2;

/** At most this many bars a day; the card lists everything. */
const MAX_BARS = 4;

/** The effort of a done activity with no plan session (D10). Unknown load stays 'other'. */
function activityEffort(
	activity: DoneActivity,
	/** Known minutes of the week's other real activities. */
	others: readonly number[]
): CalendarItem['effort'] {
	const perHour =
		activity.tss != null && activity.durationMinutes != null && activity.durationMinutes > 0
			? activity.tss / (activity.durationMinutes / 60)
			: null;
	if (perHour == null) return 'other';
	if (perHour >= 60) return 'hard';
	if (activity.durationMinutes != null && isLongAmong(activity.durationMinutes, others))
		return 'long';
	return 'easy';
}

/** A session item's name: the kind with the sport, as the Coach page says it. */
const sessionName = (session: PlanCalendarSession) =>
	kindLabel(session.kind, session.sport, sportLabel);

/** An activity's own name, else its effort with the sport; an unknown effort just the sport. */
const activityName = (activity: DoneActivity, effort: CalendarItem['effort']) =>
	activity.name ??
	(effort === 'other' ? sportLabel(activity.sport) : kindLabel(effort, activity.sport, sportLabel));

/** The items of one day, before ordering and the bar cap. */
function dayItems(
	day: Pick<PlanCalendarDay, 'date' | 'sessions' | 'activities'>,
	input: {
		/** Today. */
		today: string;
		/** Known minutes of the week's other real activities, for the LONG rule. */
		weekMinutes: (activity: DoneActivity) => readonly number[];
		/** What is planned in Intervals.icu. */
		elsewhere: readonly ElsewhereItem[];
	}
): CalendarItem[] {
	const items: CalendarItem[] = [];
	const consumed = new Set<ID>();
	const recorded = day.activities.some((activity) => !activity.simulated);

	// A completed session and the activity that did it are one item.
	for (const session of day.sessions) {
		if (session.status !== 'completed') continue;
		let activity = session.recordingId
			? day.activities.find((item) => item.id === session.recordingId)
			: undefined;
		if (!activity)
			activity = day.activities
				.filter((item) => !item.simulated && !consumed.has(item.id) && item.sport === session.sport)
				.sort((a, b) => (b.durationMinutes ?? -1) - (a.durationMinutes ?? -1))[0];
		if (activity) consumed.add(activity.id);
		items.push({
			key: session.id,
			state: 'done',
			effort: session.kind,
			sport: session.sport,
			name: sessionName(session),
			minutes: activity?.durationMinutes ?? null,
			plannedMinutes: session.minutes,
			drawn: true,
			session,
			activityId: activity?.id ?? null,
			simulated: activity?.simulated ?? false,
			load: null
		});
	}

	// Every other session keeps its own state; a past planned one proves nothing.
	for (const session of day.sessions) {
		if (session.status === 'completed') continue;
		const state: CalendarItem['state'] =
			session.status === 'withheld'
				? 'held'
				: session.status === 'missed'
					? session.skipped
						? 'skipped'
						: 'missed'
					: day.date < input.today
						? 'open'
						: 'planned';
		items.push({
			key: session.id,
			state,
			effort: session.kind,
			sport: session.sport,
			name: sessionName(session),
			minutes: session.minutes,
			plannedMinutes: session.minutes,
			// Something recorded that day stands in the grid; the card still lists this.
			drawn: !(state === 'open' && recorded),
			session,
			activityId: null,
			simulated: false,
			load: null
		});
	}

	// Every other activity is an item of its own.
	for (const activity of day.activities) {
		if (consumed.has(activity.id)) continue;
		const effort = activityEffort(activity, input.weekMinutes(activity));
		items.push({
			key: activity.id,
			state: 'done',
			effort,
			sport: activity.sport,
			name: activityName(activity, effort),
			minutes: activity.durationMinutes,
			plannedMinutes: null,
			drawn: !activity.simulated,
			session: null,
			activityId: activity.id,
			simulated: activity.simulated,
			load: null
		});
	}

	for (const elsewhere of input.elsewhere) {
		items.push({
			key: `intervals:${elsewhere.id}`,
			state: 'elsewhere',
			effort: 'other',
			sport: sportId(elsewhere.type ?? undefined),
			name: elsewhere.name,
			minutes: elsewhere.minutes,
			plannedMinutes: elsewhere.minutes,
			drawn: true,
			session: null,
			activityId: null,
			simulated: false,
			load: elsewhere.load
		});
	}

	// Done, planned, the rest, elsewhere; then by key. At most four bars.
	items.sort((a, b) => GROUP(a.state) - GROUP(b.state) || (a.key < b.key ? -1 : 1));
	let bars = 0;
	return items.map((item) => {
		if (!item.drawn) return item;
		if (bars >= MAX_BARS) return { ...item, drawn: false };
		bars++;
		return item;
	});
}

/** A side of the week's line: "--" when nothing is known, else the hours. */
const side = (known: number | null): string => (known == null ? '--' : hours(known));

/** A day written in full: "Saturday 12 February". */
const longDate = (date: string) => formatDate(date, 'weekdayDayLong');

/** The name of the week line: "This week", "Next week", "Last week", else "Week of 1 Mar". */
export function weekLineName(start: string, today: string): string {
	const monday = mondayOf(today);
	if (start === monday) return 'This week';
	if (start === shiftDay(monday, 7)) return 'Next week';
	if (start === shiftDay(monday, -7)) return 'Last week';
	return `Week of ${formatDate(start, 'day')}`;
}

/**
 * The month as weeks, from the Monday of its first day to the Sunday after its last.
 * Weeks the read model does not cover come back empty, so the grid is always whole.
 */
export function calendarMonth(input: {
	/** The plan and the activities. */
	calendar: PlanCalendarDto;
	/** The shown month, "YYYY-MM". */
	month: string;
	/** What is planned in Intervals.icu. */
	elsewhere: readonly ElsewhereItem[];
}): readonly CalendarWeekView[] {
	const { calendar, month, elsewhere } = input;
	const today = calendar.today;
	const [year, monthNumber] = month.split('-').map(Number);
	const first = `${month}-01`;
	const last = `${month}-${String(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).padStart(2, '0')}`;

	// The plan's own span, as far as the loaded weeks show it: for the "rest" word.
	const sessionDays = calendar.weeks
		.flatMap((week) => week.days)
		.filter((day) => day.sessions.length > 0)
		.map((day) => day.date)
		.sort();
	const planFirst = calendar.planId != null ? (sessionDays[0] ?? null) : null;
	const planLast = calendar.planId != null ? (sessionDays.at(-1) ?? null) : null;

	const elsewhereByDay = new Map<string, ElsewhereItem[]>();
	for (const item of elsewhere)
		elsewhereByDay.set(item.day, [...(elsewhereByDay.get(item.day) ?? []), item]);

	const weeks: CalendarWeekView[] = [];
	for (let start = mondayOf(first); start <= last; start = shiftDay(start, 7)) {
		const model: PlanCalendarWeek | undefined = calendar.weeks.find((week) => week.start === start);
		const weekActivities = (model?.days ?? []).flatMap((day) => day.activities);
		/** The minutes of the other real activities of the week. */
		const realMinutes = (self: DoneActivity) =>
			weekActivities
				.filter((item) => !item.simulated && item.id !== self.id && item.durationMinutes != null)
				.map((item) => item.durationMinutes!);

		const days: CalendarDayView[] = Array.from({ length: 7 }, (_, index) => {
			const date = shiftDay(start, index);
			const model3: PlanCalendarDay | undefined = model?.days.find((day) => day.date === date);
			const items = dayItems(
				{
					date,
					sessions: model3?.sessions ?? [],
					activities: model3?.activities ?? []
				},
				{
					today,
					weekMinutes: realMinutes,
					elsewhere: elsewhereByDay.get(date) ?? []
				}
			);
			const goal = model3?.goal?.name ?? null;
			const parts = items.map(
				(item) =>
					`${item.name}, ${hours(item.minutes)}, ${
						item.simulated && !item.session ? 'simulated' : STATE_WORD[item.state]
					}`
			);
			if (goal) parts.push(goal);
			const empty =
				planFirst != null && planLast != null && date >= planFirst && date <= planLast
					? 'rest'
					: date < today
						? 'nothing recorded'
						: 'nothing planned';
			return {
				date,
				inMonth: date.slice(0, 7) === month,
				today: date === today,
				goal,
				items,
				spoken: `${longDate(date)}: ${parts.join('; ') || empty}`
			};
		});

		// The week's totals. Skipped, held and elsewhere never count; simulated never does.
		const all = days.flatMap((day) => day.items);
		const planned = all.filter(
			(item) => item.session != null && item.state !== 'skipped' && item.state !== 'held'
		);
		const done = all.filter((item) => item.state === 'done' && !item.simulated);
		/** Adds up the known minutes; null when none are known. */
		const total = (
			items: readonly CalendarItem[],
			minutes: (item: CalendarItem) => number | null
		) => {
			let known: number | null = null;
			let unknown = 0;
			for (const item of items) {
				const value = minutes(item);
				if (value == null) unknown++;
				else known = (known ?? 0) + value;
			}
			return { known, unknown };
		};
		const plannedTotal = total(planned, (item) => item.plannedMinutes);
		const doneTotal = total(done, (item) => item.minutes);
		const over = days[6]!.date < today;
		const current = !over && days[0]!.date <= today;
		const unknown = plannedTotal.unknown + doneTotal.unknown;
		const anyKnown = plannedTotal.known != null || doneTotal.known != null;
		// Some durations unknown: the line says so. All unknown, or nothing counted: "--".
		const suffix = anyKnown && unknown > 0 ? ` + ${unknown} unknown` : '';
		const text =
			planned.length + done.length === 0 || !anyKnown
				? '--'
				: over
					? side(doneTotal.known) + suffix
					: current
						? `${side(doneTotal.known)} of ${side(plannedTotal.known)}${suffix}`
						: side(plannedTotal.known) + suffix;
		const holds = planned.length + done.length > 0;
		const primary = over ? doneTotal : plannedTotal;
		weeks.push({
			start,
			days,
			text,
			sum: holds ? side(primary.known) + (anyKnown ? suffix : '') : ''
		});
	}
	return weeks;
}
