// SPDX-License-Identifier: Apache-2.0
import { getSport, sportId, type SportId } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import { todaysSport, type CoachDay } from '$lib/contexts/coaching/application/queries/coach-day';
import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
import {
	dayMark,
	type RoadDay,
	type RoadOverview
} from '$lib/contexts/coaching/application/queries/coach-road';
import { hours } from '$lib/contexts/coaching/application/queries/duration';
import type {
	PlanCalendarDay,
	PlanCalendarWeek
} from '$lib/contexts/coaching/application/queries/plan-calendar';
import type { LibraryPreset } from '$lib/contexts/workouts/application/dto';

/**
 * What the home page's tiles say. Pure: the route supplies what it read, every date comes in,
 * and today follows the coach's own card, so Home never offers a session the coach holds back.
 */

/** The landscape behind today, by effort; a day without a session to ride has no road. */
export type HomeScene = Readonly<{ id: 'easy' | 'medium' | 'hard'; road: boolean }>;

/** Where a button goes. */
export type HomeAction = Readonly<
	{ label: string } & (
		| { kind: 'start'; planId: ID; plannedSessionId: ID }
		| { kind: 'ride'; sport: SportId }
		| { kind: 'activity'; id: ID }
		| { kind: 'library'; preset: LibraryPreset }
		| { kind: 'coach' }
	)
>;

/** The Today tile. */
export type HomeToday = Readonly<{
	kicker: 'Today' | 'Welcome';
	title: string;
	line: string;
	/** A check's warning beside a session that is still offered. */
	warning: string | null;
	scene: HomeScene;
	/** Filled; null on a day whose only action is the quiet one. */
	main: HomeAction | null;
	quiet: HomeAction | null;
}>;

/** The length offered when nothing says how long. */
const USUAL_MINUTES = 60;

const labelOf = (sport: SportId) => {
	const known = getSport(sport);
	return known.ok ? known.value.label : sport;
};
const rideNow = (sport: SportId): HomeAction => ({
	kind: 'ride',
	label: `${labelOf(sport)} now`,
	sport
});
const library = (
	label: string,
	sport: SportId,
	feel: LibraryPreset['feel'],
	minutes = USUAL_MINUTES
): HomeAction => ({ kind: 'library', label, preset: { sport, feel, minutes } });

const EASY: HomeScene = { id: 'easy', road: true };
const EMPTY_ROAD: HomeScene = { id: 'easy', road: false };
const CLIMB: HomeScene = { id: 'hard', road: true };

/** The Today tile, from the coach's card; without a plan, from the last activity alone. */
export function homeToday({
	day,
	note,
	last
}: Readonly<{
	/** The coach's day; null only when there is no plan, never when it could not be read. */
	day: CoachDay | null;
	note: CoachNote | null;
	last: ActivityListItemDto | null;
}>): HomeToday {
	const base = { kicker: 'Today', line: '', warning: null, main: null, quiet: null } as const;
	if (!day) {
		const sport = last?.sport ?? sportId();
		const free = { main: rideNow(sport), quiet: library('Pick one', sport, 'medium') };
		return last
			? { ...base, ...free, title: 'Free day', scene: { id: 'medium', road: true } }
			: {
					...base,
					...free,
					kicker: 'Welcome',
					title: `Your first ${labelOf(sport).toLowerCase()}`,
					line: 'No plan needed',
					scene: EASY
				};
	}

	const { card } = day.road;
	const sport = todaysSport(day);
	const anyway = library(`${labelOf(sport)} anyway`, sport, 'easy');
	switch (card.state) {
		case 'ride': {
			const session = day.overview.decision.session!;
			const hard = session.intensity === 'hard';
			return {
				...base,
				title: card.title,
				line: [card.big, card.sub].filter((part) => part && part !== '--').join(', '),
				warning: note?.tone === 'warn' ? note.text : null,
				scene: hard ? CLIMB : EASY,
				main: {
					kind: 'start',
					label: 'Start',
					planId: day.road.planId,
					plannedSessionId: session.id
				},
				quiet: library('Change', sport, hard ? 'hard' : 'easy', session.minutes)
			};
		}
		case 'done': {
			const session = day.road.weeks
				.flatMap((week) => week.days)
				.find((item) => item.today)?.session;
			return {
				...base,
				title: 'Done',
				line: card.big,
				scene: session?.kind === 'hard' ? CLIMB : EASY,
				main: card.recordingId
					? {
							kind: 'activity',
							label: `See the ${labelOf(sport).toLowerCase()}`,
							id: card.recordingId
						}
					: null
			};
		}
		case 'held':
			return {
				...base,
				title: card.title,
				line: note?.text ?? card.sub,
				scene: EASY,
				main: library(`${labelOf(sport)} easy`, sport, 'easy'),
				quiet: { kind: 'coach', label: 'Why' }
			};
		case 'goal-day':
			return {
				...base,
				title: card.title,
				line: day.road.goal.name,
				scene: CLIMB,
				main: rideNow(sport)
			};
		case 'over':
			return {
				...base,
				title: card.title,
				line: card.sub,
				scene: CLIMB,
				main: { kind: 'coach', label: 'New goal' }
			};
		case 'rest':
		case 'not-started':
			return { ...base, title: card.title, line: card.sub, scene: EMPTY_ROAD, quiet: anyway };
	}
}

/** Real activities of a calendar day: a simulated one is practice, not training. */
const ridden = (day: PlanCalendarDay) => day.activities.filter((activity) => !activity.simulated);

/**
 * The calendar's week, Monday first, as the coach's days: sessions come from the road, by date,
 * and a day outside the plan shows only what was recorded.
 */
export const homeWeek = (week: PlanCalendarWeek, road: RoadOverview | null): readonly RoadDay[] => {
	const planned = new Map(
		(road?.weeks ?? []).flatMap((item) => item.days).map((day) => [day.date, day])
	);
	return week.days.map((day, index): RoadDay => {
		const known = planned.get(day.date);
		if (known) return { ...known, d: index };
		const own = {
			date: day.date,
			goal: day.goal !== null,
			session: null,
			ridden: ridden(day).length > 0
		};
		return {
			...own,
			d: index,
			today: day.today,
			riddenMinutes: day.done.minutes,
			mark: dayMark(own, { today: day.date, offered: false })
		};
	});
};

/** The week's time: done, and of how much when something was planned. */
export function weekTime(week: PlanCalendarWeek): string {
	const done = hours(week.done.count ? week.done.minutes : 0);
	return week.planned.count ? `${done} of ${hours(week.planned.minutes)}` : done;
}

/** What a tap on a day opens; `ask` is a day whose planned session has no recording. */
export type HomeDayTarget =
	| Readonly<{ kind: 'activity' | 'workout'; id: ID }>
	| Readonly<{ kind: 'ask' | 'calendar' | 'coach' }>;

export function dayTarget(day: RoadDay, calendar: PlanCalendarDay): HomeDayTarget {
	switch (day.mark) {
		case 'done': {
			const [only, ...more] = ridden(calendar);
			return only && !more.length ? { kind: 'activity', id: only.id } : { kind: 'calendar' };
		}
		case 'planned':
			return { kind: 'workout', id: day.session!.workoutId };
		case 'open':
			return { kind: 'ask' };
		case 'held':
		case 'goal':
			return { kind: 'coach' };
		default:
			return { kind: 'calendar' };
	}
}

/** The newest real activity with a date; the list comes newest first. */
export const lastActivity = (items: readonly ActivityListItemDto[]): ActivityListItemDto | null =>
	items.find((item) => !item.simulated && item.recordedAt !== null) ?? null;

const DAY_MS = 86_400_000;
const parseDay = (day: string) => Date.parse(`${day}T00:00:00Z`);
const daysApart = (from: string, to: string) =>
	Math.round((parseDay(to) - parseDay(from)) / DAY_MS);

/** When an activity was, in one or two words: "Yesterday", "Tuesday", "12 Dec". */
export function whenWord(day: string, today: string): string {
	const ago = daysApart(day, today);
	if (ago === 0) return 'Today';
	if (ago === 1) return 'Yesterday';
	const name = (options: Intl.DateTimeFormatOptions) =>
		new Date(parseDay(day)).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
	return ago > 1 && ago <= 6 ? name({ weekday: 'long' }) : name({ day: 'numeric', month: 'short' });
}

/** An activity in one number: its distance, else its time, else `--`. */
export const activitySize = ({ distanceM, durationMinutes }: ActivityListItemDto): string =>
	distanceM === null ? hours(durationMinutes) : `${(distanceM / 1000).toFixed(1)} km`;

/** How far the goal is: "73 days", "Tomorrow", "Today", or "Done" once it has passed. */
export function goalWhen(date: string, today: string): string {
	const days = daysApart(today, date);
	if (days > 1) return `${days} days`;
	if (days === 1) return 'Tomorrow';
	return days === 0 ? 'Today' : 'Done';
}
