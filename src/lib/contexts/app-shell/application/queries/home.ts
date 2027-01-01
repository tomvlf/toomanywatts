// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides the data of the Home page: what to do today, how the week looks, and how far
 * away the goal is. The words those data carry live in `ui/home/home-words.ts`, because the
 * UI layer reads the messages catalog and this layer may not (eslint zones).
 */

import type { SportId } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import {
	dayMark,
	type RoadDay,
	type RoadOverview
} from '$lib/contexts/coaching/application/queries/coach-road';
import type {
	PlanCalendarDay,
	PlanCalendarWeek
} from '$lib/contexts/coaching/application/queries/plan-calendar';
import type { LibraryPreset } from '$lib/contexts/workouts/application/dto';

/**
 * What the home page says. Pure: the route supplies what it read, every date comes in,
 * and today follows the coach's own card, so Home never offers a session the coach holds back.
 * The words are built in `ui/home/home-words.ts`.
 */

/** Where a button goes. */
export type HomeAction = Readonly<
	/** The words on the button. */
	{ label: string } &
		/** Start the planned session. */
		(
			| { kind: 'start'; planId: ID; plannedSessionId: ID }
			/** Start without a plan. */
			| { kind: 'ride'; sport: SportId }
			/** Open an activity. */
			| { kind: 'activity'; id: ID }
			/** Open the library with a suitable filter. */
			| { kind: 'library'; preset: LibraryPreset }
			/** Type a swim in, which the app cannot record. */
			| { kind: 'type' }
			/** Open the coach. */
			| { kind: 'coach' }
		)
>;

/** What today says and does. */
export type HomeToday = Readonly<{
	/** What today is about. */
	title: string;
	/** The line below it. */
	line: string;
	/** A check's warning beside a session that is still offered. */
	warning: string | null;
	/** Filled; null on a day whose only action is the quiet one. */
	main: HomeAction | null;
	/** The second, less visible button; null when there is none. */
	quiet: HomeAction | null;
}>;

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

/** What a tap on a day opens; `ask` is a day whose planned session has no recording. */
export type HomeDayTarget =
	/** Open an activity or a workout. */
	| Readonly<{ kind: 'activity' | 'workout'; id: ID }>
	/** Ask what happened, or open the calendar or the coach. */
	| Readonly<{ kind: 'ask' | 'calendar' | 'coach' }>;

/**
 * What opens after a tap on a day: the activity that was done, the workout that is planned, or the
 * page that explains the day.
 */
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
