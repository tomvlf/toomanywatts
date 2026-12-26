// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells which day it is for a plan.
 */

import {
	calendarDayToEpoch,
	epochToCalendarDay,
	validateTimeZone
} from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Plan } from '../model';

/** How a plan turns moments into its own days and back. */
export type PlanCalendar = Readonly<{
	/** The day of `at`. */
	today: string;
	/** The plan day a moment falls on. */
	dayOf: (at: number) => string;
	/** The first moment of a plan day; days are 23 or 25 hours long when the clocks change. */
	startOf: (day: string) => number;
}>;

/** The two facts about its days that a plan stores. */
type Framed = Pick<Plan, 'dateFrame' | 'timeZone'>;

/**
 * The calendar a plan is written in. Goal plans store the athlete's local days
 * (dateFrame 'local'); other plans use UTC day labels. A plan restored from an older
 * backup can carry a blank or invalid timezone, which is an error, never a guessed day.
 */
export function planCalendar(plan: Framed, at: number): Result<PlanCalendar> {
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return err('clock must supply a valid timestamp.');
	const zone =
		plan.dateFrame === 'local'
			? validateTimeZone(plan.timeZone ?? 'UTC')
			: { ok: true as const, timeZone: 'UTC' };
	if (!zone.ok) return err(zone.error);
	const { timeZone } = zone;
	/** The calendar day of a moment, in the time zone of the plan. */
	const dayOf = (time: number) =>
		timeZone === 'UTC'
			? new Date(time).toISOString().slice(0, 10)
			: epochToCalendarDay(time, timeZone);
	/** The moment at which a day starts. */
	const startOf = (day: string) =>
		timeZone === 'UTC' ? Date.parse(`${day}T00:00:00Z`) : calendarDayToEpoch(day, timeZone);
	return ok({ today: dayOf(at), dayOf, startOf });
}

/** The calendar day a plan calls today. */
export function planDay(plan: Framed, at: number): Result<string> {
	const calendar = planCalendar(plan, at);
	return calendar.ok ? ok(calendar.value.today) : calendar;
}
