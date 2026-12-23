// SPDX-License-Identifier: Apache-2.0
import type { Phase, PlanWeek } from '../../domain/model';
import { weekday } from '../../domain/services/dates';

/** One planned session of a previewed week, by the weekday it falls on. */
export type PreviewSession = Readonly<{
	/** 0 = Sunday, 6 = Saturday, like the plan's training days. */
	weekday: number;
	minutes: number;
	intensity: 'easy' | 'hard';
}>;

/** One previewed week: what the coach would target and what whole workouts would fill. */
export type PlanPreviewWeek = Readonly<{
	/** 1-based week number from the plan start. */
	number: number;
	startDate: string;
	endDate: string;
	/** Calendar days in the week; only the last one may be shorter than seven. */
	days: number;
	phase: Phase;
	/** The week's minute budget after ramp, recovery and taper rules. */
	targetMinutes: number;
	/** Minutes of the whole workouts that fit; never above the target. */
	scheduledMinutes: number;
	/** Scheduled minutes of hard sessions, part of `scheduledMinutes`. */
	hardMinutes: number;
	sessions: number;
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
