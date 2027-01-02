// SPDX-License-Identifier: Apache-2.0
/**
 * @file The coaching context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build when
 * a key is missing, extra or has the wrong arguments. Read messages through `messages()` in
 * index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import { hasNoun, sportNoun } from '$lib/shared-kernel/sports';

const p = pluralForms('en');

/** The noun a sport goes by inside a sentence; a sport without its own word is a "session". */
const nounOf = (sport: string): string =>
	hasNoun(sport) ? sportNoun(sport, sport, 1, 'en') : 'session';
/** The word a session's kind goes by, capitalized. */
const kindOf = (kind: string): string =>
	kind === 'long' ? 'Long' : kind === 'hard' ? 'Hard' : 'Easy';
/** The kind words of the week bars, by their code. */
const BAR_KIND: Readonly<Record<string, string>> = {
	easy: 'easy',
	long: 'long',
	hard: 'hard',
	other: 'activity'
};
/** The words for the coach rule a change goes past, by its id. */
const RULE_WORDS: Readonly<Record<string, string>> = {
	'hard-spacing': 'Two hard days in a row',
	'taper-integrity': 'Hard work close to the goal',
	'recovery-week': 'This is a recovery week',
	'session-spike-cap': 'Longer than you are used to',
	'ramp-rate': 'A big week'
};

export const en = {
	/** Words used on several pages. */
	loading: 'Loading…',
	today: 'Today',
	/** Under today in a strip of seven days: a word of at most five letters, or the weekday. */
	today_narrow: (_weekday: string): string => 'Today',
	tomorrow: 'Tomorrow',
	yesterday: 'Yesterday',
	rest: 'Rest',
	rest_low: 'rest',
	goal: 'Goal',
	coach: 'Coach',
	workout: 'Workout',
	workout_low: 'workout',
	back: 'Back',
	start: 'Start',
	at_pool: 'At the pool',
	add: 'Add',
	done: 'Done',
	next: 'Next',
	options: 'Options',
	week: 'Week',
	weeks: 'Weeks',
	load: 'Load',
	/** Lowercase inside a sentence: the calendar card's screen-reader word before the number. */
	load_low: 'load',
	changes: 'Changes',
	month: 'Month',
	calendar: 'Calendar',
	week_n: (n: number) => `Week ${n}`,
	your_week: 'Your week',
	your_season: 'Your season',
	your_plan: 'Your plan',
	this_week: 'This week',
	next_week: 'Next week',
	last_week: 'Last week',
	week_of: (date: string) => `Week of ${date}`,
	previous_month: 'Previous month',
	next_month: 'Next month',
	of_hours: (done: string, planned: string) => `${done} of ${planned}`,
	a_week: (hours: string) => `${hours} a week`,
	days_count: (n: number) => p(n, { one: '1 day', other: `${n} days` }),
	days_to_go: (n: number) => p(n, { one: '1 day to go', other: `${n} days to go` }),
	days_ago: (n: number) => p(n, { one: '1 day ago', other: `${n} days ago` }),
	weekday_letters: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],

	/** A session's kind with its sport: "Hard ride", "Long run"; and the sport's noun alone. */
	noun: (sport: string) => nounOf(sport),
	kind_sport: (kind: 'easy' | 'long' | 'hard', sport: string) => `${kindOf(kind)} ${nounOf(sport)}`,
	kind_sport_low: (kind: 'easy' | 'long' | 'hard', sport: string) =>
		`${kindOf(kind).toLowerCase()} ${nounOf(sport)}`,
	kind_long: 'Long',
	kind_easy_low: 'easy',
	kind_hard_low: 'hard',
	kind_long_low: 'long',

	/** The parts of a season: lowercase inline; `phaseTitle()` capitalizes standalone labels. */
	phase_base: 'base',
	phase_build: 'build',
	phase_peak: 'peak',
	phase_recovery: 'recovery',
	phase_taper: 'taper',
	phase_base_why: 'Base: mostly easy endurance work to build the aerobic engine.',
	phase_build_why: 'Build: sweet spot and threshold work join the endurance rides.',
	phase_peak_why: 'Peak: the most specific, hardest work before the taper.',
	phase_recovery_why:
		'Recovery: every fourth week drops to 70% of the prior weeks to absorb the training.',
	phase_taper_why:
		'Taper: volume steps down toward 55% of the last normal week, so you arrive fresh.',

	/** The posters of the goals the setup offers. */
	poster_route_name: 'Your route',
	poster_route_size: 'GPX',
	poster_fondo_name: 'Gran fondo',
	poster_fondo_size: '120 km',
	poster_century_name: '100 km ride',
	poster_century_size: 'One day',
	poster_holiday_name: 'Holiday rides',
	poster_holiday_size: '60 km a day',
	poster_mountain_name: 'Mountain stage race',
	poster_mountain_size: '5 days',
	poster_half_name: 'Half marathon',
	poster_half_size: '21 km',
	poster_marathon_name: 'Marathon',
	poster_marathon_size: '42 km',
	poster_trail_name: 'Trail stage race',
	poster_trail_size: '5 days',
	poster_fitness_name: 'Get fitter',
	poster_fitness_size: 'No event',
	goal_swim_1500_name: '1,500\u00a0m swim',
	goal_swim_1500_size: 'In the pool',
	goal_open_water_3_name: '3 km swim',
	goal_open_water_3_size: 'Open water',
	goal_open_water_5_name: '5 km swim',
	goal_open_water_5_size: 'Open water',
	goal_row_2000_name: '2,000\u00a0m row',
	goal_row_2000_size: 'Race',
	goal_head_race_name: 'Head race',
	goal_head_race_size: '6 km river',
	goal_row_half_name: 'Row half marathon',
	goal_row_half_size: '21 km',

	/** The week strip and the lands of Home and Coach. */
	day_aria: (date: string, isToday: boolean, said: string) =>
		`${date}${isToday ? ', today' : ''}: ${said}`,
	said_goal_day: 'goal day',
	said_done: (time: string) => `done, ${time}`,
	said_rest: 'rest',
	said_no_activity: 'no activity',
	said_name_done: (name: string, time: string) => `${name}, done, ${time}`,
	said_name_missed: (name: string, time: string) => `${name}, missed, ${time}`,
	said_name_held: (name: string, time: string) => `${name}, held back, ${time}`,
	said_name_open: (name: string) => `${name}, nothing recorded`,
	said_name_time: (name: string, time: string) => `${name}, ${time}`,

	/** Today's card on the Coach page. */
	see_ride: 'See the ride',
	open_workout: 'Open the workout',
	new_goal: 'New goal',
	week_under_bike: 'The week under the bike',
	week_with_hours: (n: number, hours: string) => `Week ${n}, ${hours}`,

	/** The road the Coach page draws. */
	road_aria: 'Your season as a road. Arrow up looks ahead, arrow down looks back.',
	stop_aria: (n: number, isCurrent: boolean, phase: string, done: string, planned: string) =>
		`Week ${n}${isCurrent ? ', this week' : ''}, ${phase}, ${done} of ${planned}`,
	back_to_today: 'Back to today',

	/** The week and season panel beside the road. */
	week_before: 'Week before',
	week_after: 'Week after',
	not_planned: (hours: string) => `not planned, ${hours}`,
	effort_label: (title: string) => `Effort: ${title}`,
	time: 'Time',
	effort: 'Effort',
	biggest_week: 'Biggest week',
	goal_asks: 'Goal asks',
	longest_label: (what: string) => `Longest ${what}`,
	how_doing: 'How you are doing',
	how_feel: 'How do you feel?',
	why_this_day: 'Why this day',
	season_climb_aria: 'Your season as a climb',

	/** The week as seven bars. */
	bar_said: (day: string, kind: string, hours: string, done: boolean) =>
		`${day} ${BAR_KIND[kind] ?? kind} ${hours}${done ? ', done' : ''}`,
	said_free: (day: string) => `${day} free`,
	said_goal: (day: string) => `${day} goal`,
	bars_aria: (label: string, said: string) => `${label}: ${said || 'nothing planned'}`,

	/** The season preview's picture in the plan setup. */
	goal_hours: (hours: string) => `Goal ${hours}`,
	season_climb_label: (weeks: number, biggest: string, week: number) =>
		`Season climb: ${p(weeks, { one: '1 week', other: `${weeks} weeks` })}, biggest week ${biggest}, week ${week}`,
	season_climb_empty: 'Season climb, not planned yet',

	/** Fitness, fatigue and form. */
	fitness: 'Fitness',
	fatigue: 'Fatigue',
	form: 'Form',

	/** A past day whose session has no recording. */
	nothing_recorded: 'Nothing recorded',
	import_sport: (noun: string) => `Import the ${noun}`,
	i_missed_it: 'I missed it',

	/** The guardrails as a road report. */
	report_not_checked: 'Road report: not checked yet',
	report_heading: (clear: number, unavailable: number, fired: number) =>
		`Road report: ${[
			`${clear} clear`,
			unavailable ? `${unavailable} cannot be checked` : null,
			fired ? `${fired} reached a limit` : null
		]
			.filter(Boolean)
			.join(', ')}`,
	state_clear: 'clear',
	state_unavailable: 'cannot be checked',
	state_fired: 'limit reached',
	state_info: 'for information',
	not_medical_line: (when: string) => `${when} · not medical advice`,

	/** Heart rate and threshold estimates beside the plan. */
	hr_vs_usual: (sport: string) => `${sport} heart rate vs usual`,
	last3_above: 'Last 3 at least 5 bpm above',
	decoupling: (sport: string) => `${sport} decoupling`,
	under5: 'under 5%',
	over5: '5% or more',
	new_estimate: (text: string) => `New estimate: ${text}`,

	/** Marking missed sessions and reviewing the plan. */
	plan_adapted: 'Plan adapted.',
	no_changes: 'No plan changes.',
	plan_updated: 'Plan updated.',
	review_load: 'Review load',
	reviewing: 'Reviewing…',
	review: 'Review',
	missed_sessions: 'Missed sessions',
	past_sessions: 'Past sessions',
	confirm_missed_aria: (sport: string, date: string) =>
		`Confirm missed ${sport} session on ${date}`,
	i_missed_these: 'I missed these',
	updating: 'Updating…',
	adapt_plan: 'Adapt plan',

	/** The most minutes and the sport of each training day. */
	most_time_per_day: 'Most time per day',
	minutes_less: (day: string) => `${day}, 15 minutes less`,
	most_minutes: (day: string) => `${day}, most minutes`,
	minutes_more: (day: string) => `${day}, 15 minutes more`,
	day_sport: (day: string) => `${day} sport`,

	/** The warnings about a goal plan. */
	guardrail_warnings: 'Guardrail warnings',
	checking: 'Checking…',
	recheck_warnings: 'Recheck warnings',
	check_failed: (error: string) =>
		`Couldn't check the guardrails. Your plan is unchanged. ${error}`,
	no_warnings: 'No warnings',
	show_warnings: (n: number) => p(n, { one: 'Show 1 warning', other: `Show ${n} warnings` }),
	hide_warnings: 'Hide warnings',
	warning: 'Warning',
	data_unavailable: 'Data unavailable',

	/** The day that can be the longest. */
	longest_day: 'Longest day',
	none: 'None',

	/** The options sheet of the plan setup. */
	aim: 'Aim',
	finish: 'Finish',
	go_for_time: 'Go for a time',
	goal_name: 'Goal name',
	start_date: 'Start date',
	goal_date: 'Goal date',
	importance: 'Importance',
	priority_a: 'Biggest goal',
	priority_b: 'Important',
	priority_c: 'Just training',
	taper_days: (n: number) => `${n}-day taper`,
	season_shape: 'Season shape',
	shape_linear: 'Linear',
	shape_block: 'Block',
	shape_reverse: 'Reverse-linear',
	shape_polarized: 'Polarized',
	shape_pyramidal: 'Pyramidal',
	focus_base: 'base',
	focus_aerobic: 'aerobic',
	focus_threshold: 'threshold',
	focus_vo2max: 'VO2max',
	focus_race: 'race-specific',
	shape_stage: (percent: number, focus: string) => `${percent}% ${focus}`,

	/** Deleting every plan. */
	reset_coaching_plan: 'Reset coaching plan',
	reset_warning:
		'Deletes every saved coaching plan and its history from this device. Activities, thresholds and settings stay. If this plan was synced to Intervals.icu, its calendar events are deleted there right away — offline or mid-ride, on the next sync.',
	type_to_confirm: (token: string) => `Type ${token} to confirm`,
	resetting: 'Resetting…',
	reset_plan: 'Reset plan',

	/** Estimating FTP from a test. */
	estimate_ftp: 'Estimate FTP',
	test: 'Test',
	choose: 'Choose',
	test_8min: '8-minute test',
	test_20min: '20-minute test',
	estimate: 'Estimate',
	ftp_result: (watts: number, percent: number, best: number) =>
		`FTP ${watts} W · ${percent}% of ${best} W`,

	/** The numbers behind the season preview. */
	season_details: 'Season details',
	season_summary: 'Season summary',
	total: 'Total',
	hard_sessions: 'Hard sessions',
	most_per_week: 'Most per week',
	recent_noun: (noun: string) => `Recent ${noun}`,
	confidence: 'Confidence',
	confidence_low: 'low',
	confidence_medium: 'medium',
	longest_session: 'Longest session',
	hard_minutes_week: 'Hard minutes a week',
	goal_now_plan_aria: 'Goal, now and plan',
	last_8_weeks: 'Last 8 weeks',
	this_plan: 'This plan',
	phase: 'Phase',
	target_min: 'Target (min)',
	scheduled_min: 'Scheduled (min)',
	hard_min: 'Hard (min)',
	sessions: 'Sessions',
	empty_days: (n: number) => ` (${n} empty)`,

	/** The whole plan, week by week, with its history. */
	changes_after_today: (n: number) =>
		p(n, { one: '1 change after today', other: `${n} changes after today` }),
	audit_plan_created: 'Plan created',
	audit_today_decision: "Today's decision",
	audit_session_reviewed: 'Session reviewed',
	audit_goal_warnings: 'Guardrail warnings (no plan change)',
	audit_ai_revised: (model: string) => `Plan revised by AI (${model})`,
	audit_history_updated: 'Training history updated',
	audit_recalculated: 'Plan recalculated',
	audit_reviewed: 'Plan reviewed',
	audit_adapted: 'Plan adapted',
	audit_imported: 'Plan imported',
	replanned: 'Replanned',
	week_aria: (start: string, end: string) => `Week ${start} to ${end}`,
	load_method: (method: string | null | undefined) =>
		method === 'none' ? 'Training stress' : (method ?? 'TSS'),
	status_planned: 'planned',
	status_completed: 'completed',
	status_missed: 'missed',
	status_withheld: 'withheld',
	history: 'History',
	planned_vs_recorded: 'Planned vs. recorded',
	measure: 'Measure',
	planned: 'Planned',
	recorded: 'Recorded',
	duration: 'Duration',
	training_stress: 'Training stress',

	/** The plan setup's questions and answers. */
	pick_route: 'Pick a route.',
	pick_date: 'Pick a date.',
	date_after_start: 'The goal date must be after the start date.',
	pick_training_day: 'Pick a training day.',
	minutes_range: (day: string) => `${day}: enter 1 to 1440 whole minutes.`,
	planning: 'Planning…',
	no_workout_fits: 'No workout fits these days.',
	days_stay_empty: (n: number, noun: string) =>
		p(n, {
			one: `1 day stays empty: no ${noun} fits.`,
			other: `${n} days stay empty: no ${noun} fits.`
		}),
	biggest_week_reach: (reach: string) => `Biggest week ${reach}.`,
	longest_session_reach: (noun: string, reach: string) => `Longest ${noun} ${reach}.`,
	ask_weight_ftp: 'What do you weigh, and what is your FTP?',
	ask_ftp: 'What is your FTP?',
	ask_weight: 'What do you weigh?',
	cannot_save: (cause: string) => `Cannot save this: ${cause}`,
	cannot_estimate: (cause: string) => `Cannot estimate this route: ${cause}`,
	save_failed: (cause: string) =>
		`Couldn't finish saving the plan. Refresh the page before trying again. ${cause}`,
	back_to_date: 'Back to the date',
	back_to_goals: 'Back to the goals',
	change_date_aria: (date: string) => `Change the date, ${date}`,
	road_facts: (km: string, metres: string) => `${km} km, ${metres} m up`,
	about_hours: (hours: string) => `about ${hours}`,
	where_headed: 'Where are you headed?',
	when_is_it: 'When is it?',
	until_when: 'Until when?',
	which_days: 'Which days can you train?',
	saving: 'Saving…',
	change_plan: 'Change plan',
	create_plan: 'Create plan',
	your_routes: 'Your routes',
	estimating: 'Estimating…',
	weight_kg: 'Weight, kg',
	ftp_w: 'FTP, W',

	/** The week as seven day buttons in the setup. */
	training_days: 'Training days',
	day_kind_aria: (day: string, kind: string, hours: string) => `${day}, ${kind}, ${hours}`,
	off: 'Off',
	/** The same kinds, short enough for a day button about 40 px wide. */
	picker_easy: 'Easy',
	picker_hard: 'Hard',
	picker_long: 'Long',
	picker_off: 'Off',

	/** The calendar's Add and Move sheets. */
	add_to_today: 'Add to today',
	add_to_day: (day: string) => `Add to ${day}`,
	best: 'Best',

	/** The chosen day's card on the calendar. */
	planned_hours: (hours: string) => `Planned ${hours}`,
	held_back: 'Held back by your coach',
	not_recorded: 'Not recorded',
	not_done: 'Not done',
	skipped: 'Skipped',
	act_move: 'Move',
	act_skip: 'Skip',
	act_remove: 'Remove',
	act_restore: 'Put back',
	act_unlink: 'Unlink',
	act_aria: (act: string, name: string) => `${act} ${name}`,
	moved_from: (day: string) => `Moved from ${day}`,
	planned_in_intervals: 'Planned in Intervals.icu',
	simulated: 'Simulated',
	nothing_planned: 'Nothing planned',
	make_plan: 'Make a plan',

	/** The calendar page. */
	nothing_here: 'Nothing here yet',
	import_rides: 'Import rides',
	connect_intervals: 'Connect Intervals.icu',
	try_again: 'Try again',
	undo: 'Undo',

	/** The Coach page around the road. */
	new_plan: 'New plan',
	change_goal_days: 'Change goal or days',
	all_weeks: (n: number) => `All ${n} weeks`,
	checks: 'Checks',
	heart_rate: 'Heart rate',
	recording_coverage: 'Recording coverage',

	/** What the pages say when something went wrong; the technical part stays English. */
	error_recorder: (error: string) => `Couldn't open the recorder. Try again. ${error}`,
	error_reload_after_save:
		"Your input was saved, but Coach couldn't reload. Refresh to see the result.",
	error_saved_refresh: (cause: string) => `Your plan was saved. Refresh to see it. ${cause}`,
	error_create_plan: (error: string) => `Couldn't create a plan. ${error}`,
	plans_removed: (n: number) =>
		p(n, {
			one: 'Removed 1 coaching plan and the saved history. Activities, thresholds and settings were kept.',
			other: `Removed ${n} coaching plans and the saved history. Activities, thresholds and settings were kept.`
		}),
	error_reset: (error: string) => `Couldn't reset the coaching plan. ${error}`,
	error_review: (error: string) =>
		`Couldn't complete the plan review. ${error} Refresh and try again.`,
	error_review_reload: (error: string) =>
		`The review was saved, but Coach couldn't reload. Refresh to see the result. ${error}`,
	error_review_gone: 'The review was saved, but the plan is no longer available. Refresh the page.',
	error_adaptation: (error: string) =>
		`We couldn't finish the adaptation. Refresh the page and try again. ${error}`,
	error_coach_offer: (error: string) => `Couldn't read the coach's offer for today. ${error}`,
	error_calendar: (error: string) => `Couldn't read your calendar. ${error}`,
	error_save_change: (cause: string) => `Couldn't save the change. ${cause}`,
	error_read_days: (cause: string) => `Couldn't read the days. ${cause}`,
	error_read_workouts: (cause: string) => `Couldn't read the workouts. ${cause}`,
	error_unlink: (cause: string) => `Couldn't unlink the session. ${cause}`,

	/** The messages of a change made on the calendar. */
	swapped_with: (name: string) => `Swapped with ${name}`,
	moved_to: (day: string, warning: string | null) =>
		`Moved to ${day}${warning ? `. ${warning}` : ''}`,
	name_skipped: (name: string) => `${name} skipped`,
	name_back: (name: string) => `${name} is back`,
	name_removed: (name: string) => `${name} removed`,
	name_added: (name: string) => `${name} added`,
	move_title: (name: string) => `Move ${name}`,
	undone: 'Undone',

	/** The coach rules a change goes past, in a few words. */
	rule_words: (rule: string) => RULE_WORDS[rule] ?? 'More than your coach planned',

	/** The plural noun of a sport, for sentences such as "Recent rides". */
	sport_noun: (sport: string, label: string) =>
		hasNoun(sport) ? sportNoun(sport, label, 2, 'en') : `${label.toLowerCase()}s`
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
