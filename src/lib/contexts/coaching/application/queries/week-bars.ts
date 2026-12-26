// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws a week as bars, so the chat can show what a change does.
 */

import { formatDate, hours } from '$lib/shared-kernel/format';
import type { SportId } from '$lib/shared-kernel/sports';
import type { SessionKind } from '../../domain/services/session-kind';
import { kindLabel } from './coach-road';
import { shiftDay, type PlanCalendarDay, type PlanCalendarWeek } from './plan-calendar';
import type { RevisedSession } from './revision-preview';

/** One bar: a workout still to come, or something that was done. */
export type WeekBar = Readonly<{
	/** The unique name of the bar. */
	id: string;
	/** `other` is an activity no planned session belongs to: its effort is not known here. */
	kind: SessionKind | 'other';
	/** Null when a done activity has no measured time. */
	minutes: number | null;
	/** Whether it was done. */
	done: boolean;
}>;

/** One day of the week picture. */
export type WeekBarDay = Readonly<{
	/** The day. */
	date: string;
	/** Whether it is today. */
	today: boolean;
	/** Whether the goal is on this day. */
	goal: boolean;
	/** The bars. */
	bars: readonly WeekBar[];
	/** Minutes of the workout that would leave this day, drawn as an empty outline. */
	left: number | null;
	/** Time of the whole day; null when nothing is there or nothing was measured. */
	minutes: number | null;
}>;

/** A week as bars, with the time of what was done and what is still to come. */
export type WeekBars = Readonly<{ days: readonly WeekBarDay[]; minutes: number }>;

/** Still to be ridden: a past day's open session proves nothing, so it is not counted. */
const toCome = (day: PlanCalendarDay, today: string) =>
	day.sessions.filter((session) => session.status === 'planned' && day.date >= today);

/**
 * One week as the chat draws it: what was done, what is still to come and, against the week as it
 * is now, what would leave a day.
 */
export function weekBars(
	week: PlanCalendarWeek,
	today: string,
	now: PlanCalendarWeek = week
): WeekBars {
	const days = week.days.map((day, index): WeekBarDay => {
		const planned = toCome(day, today);
		const bars: WeekBar[] = [
			...day.activities
				.filter((activity) => !activity.simulated)
				.map((activity) => ({
					id: activity.id,
					kind:
						day.sessions.find((session) => session.recordingId === activity.id)?.kind ??
						('other' as const),
					minutes: activity.durationMinutes,
					done: true
				})),
			...planned.map(({ id, kind, minutes }) => ({ id, kind, minutes, done: false }))
		];
		const gone = toCome(now.days[index]!, today).filter(
			(session) => !planned.some((item) => item.id === session.id)
		);
		const known = bars.flatMap((bar) => bar.minutes ?? []);
		return {
			date: day.date,
			today: day.date === today,
			goal: day.goal !== null,
			bars,
			left: gone.length ? Math.max(...gone.map((session) => session.minutes)) : null,
			minutes: known.length ? known.reduce((sum, value) => sum + value, 0) : null
		};
	});
	return { days, minutes: days.reduce((sum, day) => sum + (day.minutes ?? 0), 0) };
}

/** The longest day of some weeks, so their bars share one scale. */
export const longestDay = (weeks: readonly WeekBars[]): number =>
	Math.max(
		1,
		...weeks.flatMap((week) => week.days.map((day) => Math.max(day.minutes ?? 0, day.left ?? 0)))
	);

/** "Sunday" within the next six days, else "Sun 10 Jan". */
const dayWord = (date: string, today: string) =>
	formatDate(date, date <= shiftDay(today, 6) ? 'weekday' : 'weekdayDay');

/** The text with a small first letter. */
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * What a revision does, in our own words and from our own data: the advisor's sentence is only
 * what a language model says it does. "Long ride on Sunday, easy run on Friday."
 */
export function changeWords(
	sessions: readonly RevisedSession[],
	today: string,
	sportLabel: (sport: SportId) => string
): string {
	const words = sessions.map(({ from, to }) => {
		const old = kindLabel(from.session.kind, from.session.sport, sportLabel);
		if (to.session.skipped) return `No ${small(old)} on ${dayWord(from.date, today)}`;
		const other = to.session.workoutId !== from.session.workoutId;
		// The same workout keeps its name, also where a new week would call it long.
		const name = other ? kindLabel(to.session.kind, to.session.sport, sportLabel) : old;
		const day = from.date === to.date ? '' : ` on ${dayWord(to.date, today)}`;
		if (!other) return `${name}${day}`;
		const time = hours(to.session.minutes);
		return name === old
			? `Another ${small(name)} of ${time}${day || ` on ${dayWord(to.date, today)}`}`
			: `${name} of ${time} instead of ${small(old)}${day || ` on ${dayWord(to.date, today)}`}`;
	});
	return words.map((text, index) => (index ? small(text) : text)).join(', ');
}
