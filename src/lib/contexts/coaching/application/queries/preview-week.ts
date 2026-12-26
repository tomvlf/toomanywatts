// SPDX-License-Identifier: Apache-2.0
/**
 * @file One week of a plan that is not saved yet.
 */

import type { Phase, PlanWeek } from '../../domain/model';
import { weekday } from '../../domain/services/dates';

/** One planned session of a previewed week, by the weekday it falls on. */
export type PreviewSession = Readonly<{
	/** 0 = Sunday, 6 = Saturday, like the plan's training days. */
	weekday: number;
	/** Planned minutes. */
	minutes: number;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
}>;

/** One previewed week: what the coach would target and what whole workouts would fill. */
export type PlanPreviewWeek = Readonly<{
	/** 1-based week number from the plan start. */
	number: number;
	/** Its first day. */
	startDate: string;
	/** Its last day. */
	endDate: string;
	/** Calendar days in the week; only the last one may be shorter than seven. */
	days: number;
	/** The phase of the plan. */
	phase: Phase;
	/** The week's minute budget after ramp, recovery and taper rules. */
	targetMinutes: number;
	/** Minutes of the whole workouts that fit; never above the target. */
	scheduledMinutes: number;
	/** Scheduled minutes of hard sessions, part of `scheduledMinutes`. */
	hardMinutes: number;
	/** How many sessions it has. */
	sessions: number;
	/** How many of them are hard. */
	hardSessions: number;
	/** Available days left empty because no whole workout fitted. */
	emptyDays: number;
	/** The week's sessions in date order, for what each training day becomes. */
	planned: readonly PreviewSession[];
}>;

/** Project one week of a generated plan; both planners' previews share this shape. */
export function previewWeek(week: PlanWeek, index: number, emptyDays: number): PlanPreviewWeek {
	const hard = week.sessions.filter((session) => session.intensity === 'hard');
	return {
		number: index + 1,
		startDate: week.startDate,
		endDate: week.endDate,
		days: Math.round((Date.parse(week.endDate) - Date.parse(week.startDate)) / 86_400_000) + 1,
		phase: week.phase,
		targetMinutes: week.targetMinutes,
		scheduledMinutes: week.scheduledMinutes,
		hardMinutes: hard.reduce((sum, session) => sum + session.minutes, 0),
		sessions: week.sessions.length,
		hardSessions: hard.length,
		emptyDays,
		planned: week.sessions.map(({ date, minutes, intensity }) => ({
			weekday: weekday(date),
			minutes,
			intensity
		}))
	};
}
