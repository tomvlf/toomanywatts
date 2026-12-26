// SPDX-License-Identifier: Apache-2.0
/**
 * @file Counts with days, weeks and months, and adds up the activities of each day.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { RecordingSummary } from './recording-summary';

/**
 * Calendar arithmetic and per-day totals behind the activity list, week, month and year
 * views. Days are ISO `YYYY-MM-DD` strings in the athlete's calendar; the caller decides
 * which time zone turns a timestamp into a day, so the arithmetic here is zone-free.
 */
export type CalendarDay = string;
/** What the activity calendar colours a day by: load, time or count. */
export type HeatMetric = 'load' | 'time' | 'count';
/** 0 means no activity; `unknown` means activities exist but none measured the metric. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 'unknown';

/** The summary fields one saved activity contributes to its day. */
export type CalendarActivity = Readonly<{
	/** The unique name of the activity. */
	id: ID;
	/** The sport. */
	sport: SportId;
	/** When it was, in Unix milliseconds; null when unknown. */
	recordedAt: number | null;
	/** How long, in minutes; null when unknown. */
	durationMinutes: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
	/** Whether it came from the simulator. */
	simulated: boolean;
}>;

/**
 * Why an analyzed activity has no load score, from what analysis stored: no samples to
 * score (a GPS-only file), no threshold in effect on its date, or thresholds without the
 * measurement they need (an FTP but no power). Null when it has a load, is a simulation,
 * its sport scores no load or analysis has not run yet: an unanalyzed activity is still
 * pending, not missing.
 */
export type LoadGap = 'no-samples' | 'no-threshold' | 'no-match';

/** Why a saved activity has no load score; null when it has one, or none is expected yet. */
export function loadGap(
	record: Pick<RecordingSummary, 'tss' | 'simulated' | 'performance' | 'analysis'>,
	scoresLoad: boolean
): LoadGap | null {
	if (record.tss != null || record.simulated || !scoresLoad || !record.analysis) return null;
	if (!record.performance) return 'no-samples';
	return record.analysis.thresholdSource === 'none' ? 'no-threshold' : 'no-match';
}

/**
 * Totals of one day. A sum only covers measured values; `*Missing` counts the activities
 * that had none, so a partial sum is never presented as complete.
 */
export type DayTotals = Readonly<{
	/** The day. */
	day: CalendarDay;
	/** How many activities there were. */
	activities: number;
	/** Their minutes together; null when none was measured. */
	minutes: number | null;
	/** How many activities have no minutes. */
	minutesMissing: number;
	/** Their training load together; null when none has one. */
	tss: number | null;
	/** How many activities have no load. */
	tssMissing: number;
}>;

/** One day in milliseconds. */
const DAY_MS = 86_400_000;
/** Upper bounds of levels 1-3; anything at or above the last bound is level 4. */
export const HEAT_LIMITS: Readonly<Record<HeatMetric, readonly [number, number, number]>> = {
	load: [50, 100, 150],
	time: [30, 60, 90],
	count: [2, 3, 4]
};

/** What a day looks like: 2026-12-31. */
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Validate a calendar day string, including impossible dates such as 2026-02-30. */
export function isCalendarDay(value: string): value is CalendarDay {
	const match = DAY_PATTERN.exec(value);
	if (!match) return false;
	const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
	return date.toISOString().slice(0, 10) === value;
}

/** Read a day as UTC midnight so arithmetic never crosses a daylight-saving shift. */
const toUtc = (day: CalendarDay) => Date.parse(`${day}T00:00:00Z`);
/** The day of a moment. */
const fromUtc = (ms: number): CalendarDay => new Date(ms).toISOString().slice(0, 10);

/** Shift a day by whole days, forwards or backwards. */
export const addDays = (day: CalendarDay, days: number): CalendarDay =>
	fromUtc(toUtc(day) + days * DAY_MS);

/** Monday is 0 and Sunday is 6, matching ISO weeks. */
export const weekdayIndex = (day: CalendarDay) => (new Date(toUtc(day)).getUTCDay() + 6) % 7;

/** The Monday on or before a day. */
export const weekStart = (day: CalendarDay) => addDays(day, -weekdayIndex(day));

/** Monday to Sunday of the week holding the day. */
export function weekDays(day: CalendarDay): CalendarDay[] {
	const start = weekStart(day);
	return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** ISO 8601 week number: the week holding the year's first Thursday is week 1. */
export function isoWeek(day: CalendarDay): number {
	const thursday = addDays(day, 3 - weekdayIndex(day));
	const yearStart = toUtc(`${thursday.slice(0, 4)}-01-01`);
	return Math.floor((toUtc(thursday) - yearStart) / DAY_MS / 7) + 1;
}

/** A number with two digits. */
const pad = (n: number) => String(n).padStart(2, '0');

/** Shift by whole months, clamping to the last day so Jan 31 + 1 month is Feb 28/29. */
export function addMonths(day: CalendarDay, months: number): CalendarDay {
	const [year, month, date] = day.split('-').map(Number);
	const index = year * 12 + month - 1 + months;
	const y = Math.floor(index / 12),
		m = (index % 12) + 1;
	const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return `${y}-${pad(m)}-${pad(Math.min(date, last))}`;
}

/** Full Monday-first weeks covering a month; days outside it are kept and flagged by callers. */
export function monthWeeks(year: number, month: number): CalendarDay[][] {
	const first = `${year}-${pad(month)}-01`;
	const last = fromUtc(Date.UTC(year, month, 0));
	const weeks: CalendarDay[][] = [];
	for (let start = weekStart(first); start <= last; start = addDays(start, 7))
		weeks.push(weekDays(start));
	return weeks;
}

/**
 * Week columns of a year heatmap, Monday first. Cells before Jan 1 and after Dec 31 are
 * null so the grid never draws a neighbouring year's days as this year's.
 */
export function yearWeeks(year: number): (CalendarDay | null)[][] {
	const first = `${year}-01-01`,
		last = `${year}-12-31`;
	const weeks: (CalendarDay | null)[][] = [];
	for (let start = weekStart(first); start <= last; start = addDays(start, 7))
		weeks.push(weekDays(start).map((day) => (day < first || day > last ? null : day)));
	return weeks;
}

/** Add one optional measurement to a running sum, keeping "nothing measured" as null. */
function addMeasured(sum: number | null, value: number | null) {
	return value == null || !Number.isFinite(value) ? sum : (sum ?? 0) + value;
}

/**
 * Sum dated, non-simulated activities per day. Undated activities have no day and
 * simulations do not count as training, so both stay out of every calendar total.
 */
export function dailyTotals(
	activities: readonly CalendarActivity[],
	dayOf: (time: number) => CalendarDay
): Map<CalendarDay, DayTotals> {
	const days = new Map<CalendarDay, DayTotals>();
	for (const activity of activities) {
		if (activity.recordedAt == null || activity.simulated) continue;
		const day = dayOf(activity.recordedAt);
		const prior = days.get(day) ?? {
			day,
			activities: 0,
			minutes: null,
			minutesMissing: 0,
			tss: null,
			tssMissing: 0
		};
		days.set(day, {
			day,
			activities: prior.activities + 1,
			minutes: addMeasured(prior.minutes, activity.durationMinutes),
			minutesMissing: prior.minutesMissing + (activity.durationMinutes == null ? 1 : 0),
			tss: addMeasured(prior.tss, activity.tss),
			tssMissing: prior.tssMissing + (activity.tss == null ? 1 : 0)
		});
	}
	return days;
}

/** Sum day totals over an inclusive range, carrying the missing counts along. */
export function rangeTotals(
	days: ReadonlyMap<CalendarDay, DayTotals>,
	from: CalendarDay,
	to: CalendarDay
): Omit<DayTotals, 'day'> {
	let activities = 0,
		minutes: number | null = null,
		minutesMissing = 0,
		tss: number | null = null,
		tssMissing = 0;
	for (const totals of days.values()) {
		if (totals.day < from || totals.day > to) continue;
		activities += totals.activities;
		minutes = addMeasured(minutes, totals.minutes);
		minutesMissing += totals.minutesMissing;
		tss = addMeasured(tss, totals.tss);
		tssMissing += totals.tssMissing;
	}
	return { activities, minutes, minutesMissing, tss, tssMissing };
}

/** The value a heatmap draws for a day; null when the day's activities measured none. */
export function heatValue(totals: Omit<DayTotals, 'day'> | undefined, metric: HeatMetric) {
	if (!totals?.activities) return 0;
	if (metric === 'count') return totals.activities;
	return metric === 'load' ? totals.tss : totals.minutes;
}

/** Shade a day: 0 without activity, `unknown` when unmeasured, otherwise 1-4 by fixed bounds. */
export function heatLevel(
	totals: Omit<DayTotals, 'day'> | undefined,
	metric: HeatMetric
): HeatLevel {
	if (!totals?.activities) return 0;
	const value = heatValue(totals, metric);
	if (value == null) return 'unknown';
	const [a, b, c] = HEAT_LIMITS[metric];
	return value < a ? 1 : value < b ? 2 : value < c ? 3 : 4;
}

/**
 * Consecutive Monday-to-Sunday weeks with at least one counted activity, ending this week,
 * or last week while this week has none yet: a week in progress does not break the streak.
 */
export function weekStreak(activeDays: Iterable<CalendarDay>, today: CalendarDay): number {
	const weeks = new Set<CalendarDay>();
	for (const day of activeDays) weeks.add(weekStart(day));
	let week = weekStart(today);
	if (!weeks.has(week)) week = addDays(week, -7);
	let streak = 0;
	while (weeks.has(week)) {
		streak++;
		week = addDays(week, -7);
	}
	return streak;
}
