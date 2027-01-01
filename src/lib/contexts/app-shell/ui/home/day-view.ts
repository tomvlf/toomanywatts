// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says what Home shows for one day of this week: the kind of landscape, the words on it and the
 * buttons under it. The words and buttons of today come from the coach's own card (`homeToday`), so
 * Home never offers a session that the coach holds back.
 */
import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';
import { formatDate, formatTime, hours } from '$lib/shared-kernel/format';
import { sportName } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';
import type { HomeKind, HomeLook } from '$lib/ui/art/home.js';
import { sportLabel } from '$lib/contexts/coaching/application/dto';
import type { CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import {
	kindLabel,
	type RoadDay,
	type RoadDaySession
} from '$lib/contexts/coaching/application/queries/coach-road';
import type { HomeDayTarget, HomeToday } from '../../application/queries/home';
import { messages } from '../messages';
import type { Hills } from './hills';

/** What the drawing of a day needs, without who is in it and how full the bottle is. */
export type DayLook = Pick<HomeLook, 'kind' | 'steps' | 'written' | 'done' | 'held' | 'absent'>;
/** The picture of a day and the words on it. */
export type DayView = Readonly<{
	/** What is drawn. */
	look: DayLook;
	/** The words in large letters. */
	title: string;
	/** The line below them. */
	line: string;
}>;
/** What a button on another day than today does. */
export type DayButton = Readonly<
	/** The words on it. */
	{ label: string } &
		/** Go back to today, or open the import, the coach or the calendar on this day. */
		(
			| { kind: 'today' | 'import' | 'missed' | 'coach' | 'calendar' }
			/** Let the workout trade places with today's. */
			| { kind: 'swap'; sessionId: ID }
			/** Open an activity or a workout. */
			| { kind: 'activity' | 'workout'; id: ID }
		)
>;

/** The landscape of a session: every run has the run's own, the others have the one of their effort. */
export const landOf = ({
	kind,
	sport
}: Pick<RoadDaySession, 'kind' | 'sport'>): Exclude<HomeKind, 'new'> =>
	sport === 'run'
		? 'run'
		: sport === 'swim' || sport === 'row'
			? kind === 'hard'
				? `${sport}hard`
				: kind === 'easy' || kind === 'long'
					? sport
					: `${sport}medium`
			: kind;

/** An hour of easy riding, for a day without a known workout. */
const EASY_HOUR = [[60, 0.56]] as const;

/** The hills of a session, or one low hill of its length while its steps are unknown. */
const stepsOf = (hills: Hills | null, minutes: number) =>
	hills?.steps ?? [[Math.max(1, minutes), 0.6] as const];

/** Today, from the coach's card. */
export function todayView({
	card,
	day,
	first,
	hills,
	now
}: Readonly<{
	/** The words and buttons of today. */
	card: HomeToday;
	/** The coach's day; null without a plan. */
	day: CoachDay | null;
	/** Whether there is nothing yet: no plan and no activity. */
	first: boolean;
	/** The hills of today's workout; null while they are read, and when there are none. */
	hills: Hills | null;
	/** The time now, in ms. */
	now: number;
}>): DayView {
	const m = messages();
	const { title, line } = card;
	if (first) return { look: { kind: 'new' }, title, line };
	if (!day)
		return { look: { kind: 'easy', steps: EASY_HOUR }, title, line: line || m.ride_what_you_like };

	const session = day.road.weeks.flatMap((week) => week.days).find((item) => item.today)?.session;
	switch (day.road.card.state) {
		case 'ride': {
			// The coach's choice; on a day with two sessions it need not be the one on the road.
			const offered = day.overview.decision.session!;
			const kind = session?.id === offered.id ? session.kind : offered.intensity;
			return {
				look: {
					kind: landOf({ kind, sport: offered.sport ?? 'ride' }),
					steps: stepsOf(hills, offered.minutes),
					written: offered.intensity === 'hard' && !!hills?.names.length
				},
				title,
				line: m.done_at(hours(offered.minutes), formatTime(now + offered.minutes * 60_000))
			};
		}
		case 'done':
		case 'held': {
			const past = day.road.card.state === 'done' ? { done: true } : { held: true };
			return {
				look: session
					? { kind: landOf(session), steps: stepsOf(hills, session.minutes), ...past }
					: { kind: 'easy', steps: EASY_HOUR, ...past },
				title,
				line
			};
		}
		case 'goal-day':
			return { look: { kind: 'goal' }, title, line };
		case 'over':
		case 'rest':
		case 'not-started':
			return { look: { kind: 'rest' }, title, line };
	}
}

/** The name of a day beside today: "Yesterday", "Tomorrow" or "Saturday". */
export function dayWord(date: string, today: string): string {
	const m = messages();
	const ahead = calendarDayDiff(today, date);
	if (ahead === 0) return m.day_today;
	if (ahead === 1) return m.day_tomorrow;
	return ahead === -1 ? m.day_yesterday : formatDate(date, 'weekday');
}

/** Another day of this week. */
export function dayView({
	day,
	hills,
	today,
	goal,
	planned
}: Readonly<{
	/** The day. */
	day: RoadDay;
	/** The hills of its workout; null while they are read, and when there are none. */
	hills: Hills | null;
	/** The date of today. */
	today: string;
	/** The name of the goal; null without a plan. */
	goal: string | null;
	/** Whether there is a plan: without one an empty day is not called rest. */
	planned: boolean;
}>): DayView {
	const m = messages();
	const when = dayWord(day.date, today);
	const { session, mark } = day;
	if (mark === 'goal') return { look: { kind: 'goal' }, title: goal ?? m.goal_day, line: when };
	if (!session) {
		if (mark === 'done')
			return {
				look: { kind: 'easy', steps: EASY_HOUR, done: true },
				title: m.done,
				line: m.line_when(when, hours(day.riddenMinutes))
			};
		const empty = day.date < today ? m.no_activity : m.free_day;
		return { look: { kind: 'rest' }, title: planned ? m.rest_day : empty, line: when };
	}
	const look = { kind: landOf(session), steps: stepsOf(hills, session.minutes) };
	const title = kindLabel(session.kind, session.sport, sportLabel);
	switch (mark) {
		case 'done': {
			const line = m.line_when(when, hours(session.done ?? day.riddenMinutes));
			return { look: { ...look, done: true }, title, line };
		}
		case 'held':
			return { look: { ...look, held: true }, title, line: m.held_back(when) };
		case 'missed':
			return { look: { ...look, absent: true }, title, line: m.missed(when) };
		case 'open':
			return { look: { ...look, absent: true }, title, line: m.nothing_recorded(when) };
		default: {
			const written = session.intensity === 'hard' && !!hills?.names.length;
			return { look: { ...look, written }, title, line: m.line_when(when, hours(session.minutes)) };
		}
	}
}

/** The buttons of another day, the main one first. A past workout cannot move: that day is over. */
export function dayButtons({
	day,
	target,
	today,
	swaps,
	planned,
	marks
}: Readonly<{
	/** The day. */
	day: RoadDay;
	/** What opens for this day, from `dayTarget`. */
	target: HomeDayTarget;
	/** The date of today. */
	today: string;
	/** Whether its workout can move to today. */
	swaps: boolean;
	/** Whether there is a plan. */
	planned: boolean;
	/** Whether this plan lets the athlete say that a session was missed. */
	marks: boolean;
}>): readonly DayButton[] {
	const m = messages();
	/** The way back to today, on every other day. */
	const BACK: DayButton = { kind: 'today', label: m.day_today };
	const { session } = day;
	/** The sport in words, or the generic activity word without a session. */
	const sport = session ? sportName(session.sport, sportLabel(session.sport)) : m.activity_word;
	switch (day.mark) {
		case 'done':
			return target.kind === 'activity'
				? [{ kind: 'activity', id: target.id, label: m.see_sport(sport) }, BACK]
				: [{ kind: 'calendar', label: m.see_day }, BACK];
		case 'planned':
			return swaps
				? [{ kind: 'swap', sessionId: session!.id, label: m.swap_today }, BACK]
				: [{ kind: 'workout', id: session!.workoutId, label: m.see_workout }, BACK];
		case 'missed':
			return [{ kind: 'workout', id: session!.workoutId, label: m.see_workout }, BACK];
		case 'open':
			return [
				{ kind: 'import', label: m.import_sport(sport) },
				marks ? { kind: 'missed', label: m.missed_it } : BACK
			];
		case 'held':
			return [{ kind: 'coach', label: m.why }, BACK];
		case 'goal':
			return [{ kind: 'coach', label: m.see_plan }, BACK];
		default:
			return planned && day.date > today
				? [{ kind: 'calendar', label: m.add_workout }, BACK]
				: [BACK];
	}
}
