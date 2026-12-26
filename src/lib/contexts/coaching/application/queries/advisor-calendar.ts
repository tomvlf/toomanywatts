// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the short calendar that the chat may read.
 */

import type { PlanCalendarDto } from './plan-calendar';

/** The names of the days, starting with Sunday. */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The weekday of an ISO day, in plain UTC arithmetic. */
export const weekdayOf = (day: string): string =>
	WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]!;

/**
 * The calendar as the AI advisor reads it: only the days with something on them, with their
 * weekday, and only the facts it can use. A year of empty days would cost the athlete tokens,
 * and a language model counts weekdays badly.
 */
export function advisorCalendar(calendar: PlanCalendarDto) {
	return {
		today: calendar.today,
		todayIs: weekdayOf(calendar.today),
		plan: calendar.planId && {
			planId: calendar.planId,
			revision: calendar.revision,
			firstDay: calendar.firstDay,
			lastDay: calendar.lastDay
		},
		goal: calendar.goal,
		weeks: calendar.weeks
			.filter((week) => week.planned.count || week.done.count)
			.map((week) => ({
				start: week.start,
				plannedMinutes: week.planned.minutes,
				doneMinutes: week.done.minutes,
				doneLoad: week.done.tss,
				days: week.days
					.filter((day) => day.sessions.length || day.activities.some((item) => !item.simulated))
					.map((day) => ({
						date: day.date,
						weekday: weekdayOf(day.date),
						...(day.sessions.length && {
							planned: day.sessions.map((session) => ({
								sessionId: session.id,
								workoutId: session.workoutId,
								sport: session.sport,
								kind: session.kind,
								minutes: session.minutes,
								load: session.estimatedTss,
								status: session.skipped ? 'skipped' : session.status
							}))
						}),
						...(day.activities.length && {
							done: day.activities
								.filter((item) => !item.simulated)
								.map((item) => ({
									activityId: item.id,
									sport: item.sport,
									minutes: item.durationMinutes,
									load: item.tss
								}))
						})
					}))
			}))
	};
}
