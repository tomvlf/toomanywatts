// SPDX-License-Identifier: Apache-2.0
/**
 * @file Divides a season into phases: first a base, then harder work, then rest before the goal. The
 * "taper" is that rest.
 */

import { addDaysToCalendarDay, calendarDayDiff } from '$lib/shared-kernel/calendar-core';
import type { Periodization, Phase } from '../model';
import { daysBetween } from './dates';

/**
 * The season shape the phase policy reads. A full GeneratePlanInput satisfies
 * it, and a goal plan can supply just its stored start date, goal date,
 * priority and periodization.
 */
export type PhaseSeason = Readonly<{
	/** The first day. */
	startDate: string;
	/** The day of the goal and how important it is. */
	goal: Readonly<{ date: string; priority: 'A' | 'B' | 'C' }>;
	/** How the season builds up. */
	periodization: Periodization;
}>;

/** What a stage trains. */
export type Focus = 'base' | 'aerobic' | 'threshold' | 'vo2max' | 'race';
/** Shares partition the pre-taper calendar, not workout minutes or measured intensity zones. */
type Template = readonly Readonly<{ focus: Focus; share: number }>[];

// Adapted from enduragent's MIT-licensed PHASE_TEMPLATES; see ../../THIRD-PARTY.md.
export const PERIODIZATION_TEMPLATES: Readonly<Record<Periodization, Template>> = {
	linear: [
		{ focus: 'base', share: 0.45 },
		{ focus: 'threshold', share: 0.35 },
		{ focus: 'race', share: 0.2 }
	],
	block: [
		{ focus: 'aerobic', share: 0.3 },
		{ focus: 'threshold', share: 0.3 },
		{ focus: 'vo2max', share: 0.25 },
		{ focus: 'race', share: 0.15 }
	],
	'reverse-linear': [
		{ focus: 'vo2max', share: 0.45 },
		{ focus: 'aerobic', share: 0.35 },
		{ focus: 'race', share: 0.2 }
	],
	polarized: [
		{ focus: 'aerobic', share: 0.4 },
		{ focus: 'base', share: 0.35 },
		{ focus: 'threshold', share: 0.25 }
	],
	pyramidal: [
		{ focus: 'base', share: 0.35 },
		{ focus: 'aerobic', share: 0.3 },
		{ focus: 'threshold', share: 0.2 },
		{ focus: 'race', share: 0.15 }
	]
};

/** The plan phase a template stage becomes: base and aerobic are base, race is peak. */
export function phaseOfFocus(focus: Focus): Exclude<Phase, 'taper' | 'recovery'> {
	return focus === 'base' || focus === 'aerobic' ? 'base' : focus === 'race' ? 'peak' : 'build';
}

/**
 * How much a season week may grow above the most of the four weeks before it: 5% with recent
 * evidence for every sport, half of that without.
 */
export const RAMP_RATE = { supported: 0.05, limited: 0.025 } as const;
/** Share of a normal training day kept in the taper: a 45% reduction, inside the Bosquet 2007 band. */
export const TAPER_TARGET_DEFAULT = 0.55;
/** The last days before the goal that never hold a hard session. */
export const TAPER_HARD_FREE_DAYS = 2;

/** Limit the priority-based taper to a rounded quarter of the validated horizon, with a one-day floor. */
export function taperDays(input: PhaseSeason): number {
	const configured = { A: 14, B: 7, C: 3 }[input.goal.priority];
	return Math.max(
		1,
		Math.min(configured, Math.round(daysBetween(input.startDate, input.goal.date) / 4))
	);
}

/**
 * Classify a date within the season for weekly budgets and individual slots.
 * Taper overrides the template, and short horizons stay in base until taper
 * rather than compressing build or peak into the remaining days.
 */
export function phaseOnDate(input: PhaseSeason, date: string): Phase {
	const total = daysBetween(input.startDate, input.goal.date);
	const offset = daysBetween(input.startDate, date);
	if (daysBetween(date, input.goal.date) <= taperDays(input)) return 'taper';
	if (total < 21) return 'base';
	const week = Math.floor(offset / 7);
	// Do not stack a routine recovery week immediately before taper.
	// Offset 13 is the last day of the following microcycle; it too must precede taper.
	if (week % 4 === 3 && total - week * 7 - 13 > taperDays(input)) return 'recovery';
	// Recovery overlays calendar time rather than shifting subsequent stage boundaries.
	const fraction = offset / (total - taperDays(input));
	let boundary = 0;
	for (const stage of PERIODIZATION_TEMPLATES[input.periodization]) {
		boundary += stage.share;
		if (fraction < boundary) {
			return phaseOfFocus(stage.focus);
		}
	}
	return 'peak';
}

/**
 * Classify one plan week the way the legacy season planner labels it: a week
 * touching the taper uses taper limits for the whole week, otherwise the phase
 * at its start date. Each session still carries its own date's phase.
 */
export function phaseOnWeek(season: PhaseSeason, weekStart: string, weekEnd: string): Phase {
	const days = calendarDayDiff(weekStart, weekEnd) + 1;
	for (let index = 0; index < days; index++) {
		if (phaseOnDate(season, addDaysToCalendarDay(weekStart, index)) === 'taper') return 'taper';
	}
	return phaseOnDate(season, weekStart);
}
