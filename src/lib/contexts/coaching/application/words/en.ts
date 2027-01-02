// SPDX-License-Identifier: Apache-2.0
/**
 * @file The sentences the coach's read models build, in English. This file is the contract:
 * `CoachWords` is its type and fr.ts and nl.ts must match it, or the build fails.
 */

import { sportNoun } from '$lib/shared-kernel/sports';

/** The noun of a sport, by its id: "ride" or "rides". */
const noun = (sport: string, count = 1): string => sportNoun(sport, sport, count, 'en');

export const en = {
	/** Today's card on the road. */
	tomorrow: 'tomorrow',
	starts_in: (days: number) => (days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`),
	first_up: (session: string) => `First: ${session}`,
	next_up: (session: string) => `Next: ${session}`,
	planned_was: (session: string) => `Planned: ${session}`,
	goal_day: 'Goal day',
	season_done: 'Season done',
	goal_was: (date: string) => `Goal was ${date}`,
	rest_day: 'Rest day',
	not_today: 'Not today',
	sport_done: (sport: string, label: string) => `${label} done`,

	/** The note of a check that fired, by rule id; the value is what the athlete answered. */
	check_lines: {
		'guardrail-soreness': (value: number | null) =>
			value === null
				? 'You reported high soreness: keep today easy.'
				: `Soreness ${value} of 7: keep today easy.`,
		'guardrail-hooper-load': (value: number | null) =>
			value === null
				? 'Your wellness score is high: keep today easy.'
				: `Wellness score ${value} of 28: keep today easy.`,
		'guardrail-hrv-below-baseline': () => 'HRV is below your usual: keep today easy.',
		'guardrail-yesterday-hard': () => 'Yesterday was harder than planned: keep today easy.',
		'guardrail-today-hard': () =>
			'Recent training was harder than planned: keep the next hard day easy.',
		'guardrail-high-zone-time': () => 'Many hard minutes in 48 h: keep the next hard day easy.',
		'guardrail-high-session-rpe': () =>
			'A recent session felt very hard: keep the next hard day easy.',
		'guardrail-weekly-load-spike': () => 'Last week went well over plan.',
		'guardrail-polarization-breach': () => 'Few easy minutes in the last 7 days.',
		'guardrail-training-monotony': () => 'Your days are too much alike.'
	} as Readonly<Record<string, (value: number | null) => string>>,
	/** Why a check held a session back, by rule id. */
	held_reasons: {
		'guardrail-soreness': 'You reported high soreness.',
		'guardrail-hooper-load': 'Your wellness score is high.',
		'guardrail-hrv-below-baseline': 'HRV is below your usual.',
		'guardrail-yesterday-hard': 'Yesterday was harder than planned.',
		'guardrail-today-hard': 'Recent training was harder than planned.',
		'guardrail-high-zone-time': 'You had many hard minutes in 48 h.',
		'guardrail-high-session-rpe': 'A recent session felt very hard.'
	} as Readonly<Record<string, string>>,

	/** The line under today's card. */
	skipped: (sport: string) => `You skipped this ${noun(sport)}.`,
	marked_missed: (sport: string) => `You marked this ${noun(sport)} as missed.`,
	counted_missed: 'Counted as missed.',
	check_held: (sport: string) => `A check held this ${noun(sport)} back.`,
	none_for_days: (sport: string, days: number) =>
		`No ${noun(sport)} recorded for ${days} days, so no hard ${noun(sport)} today.`,
	none_yet: (sport: string) =>
		`No ${noun(sport, 2)} recorded yet, so no hard ${noun(sport)} today.`,
	too_few: (sport: string) =>
		`Not enough recent ${noun(sport, 2)} for a hard ${noun(sport)} today.`,
	checks_failed: "Couldn't run today's checks.",
	hard_unconfirmed: (sport: string) =>
		`Little recent training recorded: take this ${noun(sport)} with care.`,
	days_unknown:
		'This plan came without your training days. Choose them under Change goal or days, so it can follow your training.',
	all_clear: 'Nothing stands in the way today.',

	/** The reasons in "Why this day". */
	why_hard: (week: number, hard: number, sport: string) =>
		hard === 1
			? `Week ${week} has one hard ${noun(sport)}, and this is it.`
			: `Week ${week} has ${hard} hard ${noun(sport, 2)}.`,
	why_long: (week: number, sport: string) =>
		`Week ${week} has one long ${noun(sport)}, and this is it.`,
	last_hard: (sport: string, days: number) =>
		`Your last hard ${noun(sport)} was ${days} ${days === 1 ? 'day' : 'days'} ago.`,
	within_longest: (planned: string, sport: string, longest: string) =>
		`${planned} is within your longest ${noun(sport)} of the last 30 days, ${longest}.`,
	planned_done: (planned: string, done: string) => `Planned ${planned}, done ${done}.`,
	rest_of_week: 'The rest of the week stays as planned.',
	none_on_day: (sport: string, weekday: string) => `No ${noun(sport)} planned on ${weekday}.`,
	yesterday_hard: (sport: string) => `Yesterday was your hard ${noun(sport)}.`,
	day_is_long: (weekday: string, sport: string) => `${weekday} is your long ${noun(sport)}.`,
	not_in_time: 'It was not recorded in time.',
	none_since: (sport: string, date: string) => `No ${noun(sport)} recorded since ${date}.`,
	no_hard_ones: (sport: string) =>
		`Without enough recent ${noun(sport, 2)} the coach gives no hard ones.`,
	plan_unchanged: 'The rest of your plan has not changed.',

	/** The calendar. */
	states: {
		done: 'done',
		planned: 'planned',
		held: 'held back',
		open: 'not recorded',
		missed: 'not done',
		skipped: 'skipped',
		elsewhere: 'planned in Intervals.icu'
	},
	simulated: 'simulated',
	rest: 'rest',
	nothing_recorded: 'nothing recorded',
	nothing_planned: 'nothing planned',
	plus_unknown: (count: number) => ` + ${count} unknown`,
	done_of: (done: string, planned: string) => `${done} of ${planned}`,

	/** Moving a workout. */
	swap_with: (session: string) => `Swap with ${session}`,
	free: 'Free',
	rules: {
		'hard-spacing': 'Two hard days in a row',
		'taper-integrity': 'Hard work close to the goal',
		'recovery-week': 'This is a recovery week',
		'session-spike-cap': 'Longer than you are used to',
		'ramp-rate': 'A big week'
	} as Readonly<Record<string, string>>,
	more_than_planned: 'More than your coach planned',

	/** What a change from the chat does. `on` is the day; null when the day stays. */
	change_none: (session: string, on: string) => `No ${session} on ${on}`,
	change_moved: (session: string, on: string | null) => `${session}${on ? ` on ${on}` : ''}`,
	change_other: (session: string, time: string, on: string) =>
		`Another ${session} of ${time} on ${on}`,
	change_instead: (session: string, time: string, old: string, on: string) =>
		`${session} of ${time} instead of ${old} on ${on}`,

	/** A threshold estimate that moved. */
	threshold_pace: (pace: string) => `threshold pace ${pace}`,
	threshold_hr: (bpm: number) => `threshold heart rate ${bpm} bpm`,

	/** The names of the coach's checks, by id. */
	checks: {
		yesterday: 'Yesterday’s load',
		today: 'Today’s load',
		'high-zone': 'High-zone time, 48 h',
		polarization: 'Polarization, 7 days',
		spike: 'Weekly load spike',
		monotony: 'Monotony, 14 days',
		soreness: 'Soreness',
		hooper: 'Wellness score',
		hrv: 'HRV, 7 days',
		'session-rpe': 'Session effort, 3 days',
		strain: 'Strain, 14 days'
	} as Readonly<Record<string, string>>
};

/** The words every locale must have. */
export type CoachWords = typeof en;
