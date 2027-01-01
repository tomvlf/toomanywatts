// SPDX-License-Identifier: Apache-2.0
/**
 * @file The workouts context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';

const p = pluralForms('en');

export const en = {
	/** The workout editor. */
	editor_title: 'Workout editor',
	workout_name: 'Workout name',
	sport: 'Sport',
	step_legend: (n: number) => `Step ${n}`,
	minutes: 'Minutes',
	target: 'Target',
	target_pace: 'Pace',
	target_hr: 'Heart rate',
	target_power: 'Power',
	fastest_pace: (metres: number) => `Fastest (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	slowest_pace: (metres: number) => `Slowest (m:ss/${metres === 1000 ? 'km' : `${metres} m`})`,
	distance_step: 'Distance step with CSS target',
	metres: 'Distance (m)',
	percent_css: 'Intensity (% CSS)',
	rest_seconds: 'Rest afterwards (s)',
	minimum_bpm: 'Minimum (bpm)',
	maximum_bpm: 'Maximum (bpm)',
	power_watts: 'Power (W)',
	remove_step: (n: number) => `Remove step ${n}`,
	add_step: 'Add step',
	saving: 'Saving…',
	save_workout: 'Save workout',
	picture_draft_label: 'The workout so far',

	/** The threshold line of the picture, and the words around the workout page. */
	threshold_ftp: (ftp: number) => `FTP ${ftp} W`,
	threshold: 'Threshold',
	css_required: 'Add your CSS on Athlete to calculate the time and pace of this workout.',
	open_failed: (error: string) => `Couldn’t open the workout. ${error}`,
	opening: 'Opening workout…',
	save: 'Save',
	done: 'Done',
	picture_label: (title: string) => `${title}, target profile`,
	time: 'Time',
	load: 'Load',
	start: 'Start',
	steps: 'Steps',
	intensity_factor: 'Intensity factor',
	cadence: 'Cadence',
	connect_devices: 'Connect devices',
	at_pool: 'At the pool',
	pool_step: (current: number, total: number) => `Step ${current} of ${total}`,
	pool_progress: (done: number, total: number) => `${done} of ${total} steps done`,
	pool_rest: (seconds: number) => `Rest afterwards: ${seconds} s`,
	keep_screen_on: 'Keep the screen on',
	screen_on: 'Screen wake lock is on.',
	release_screen: 'Let the screen sleep',
	pool_complete: 'Workout complete. Log what you actually swam.',
	log_swim: 'Log this swim',
	reset_progress: 'Reset progress',
	pool_swim_only: 'This page is only for swimming workouts.',
	pool_offline_hint:
		'This workout and your progress stay on this device, including when the phone locks.',

	/** The origin of a local workout without a calibrated effort. */
	basic: 'Basic',
	your_workout: 'Your workout',

	/** The zone names the workout page shows, by zone number. */
	zones: {
		1: 'Z1 recovery',
		2: 'Z2 endurance',
		3: 'Z3 tempo',
		4: 'Z4 threshold',
		5: 'Z5 VO2 max',
		6: 'Z6 anaerobic',
		7: 'Z7 max'
	},

	/** The library page and its sheets. */
	library_title: 'Library',
	search: 'Search',
	yours: 'Yours',
	create_workout: 'Create workout',
	workouts: 'Workouts',
	no_workouts: 'No workouts here yet.',
	another: 'Another',
	library_not_on_device: 'The library is not on this device yet.',
	try_again: 'Try again',
	on_this_device: 'On this device',
	search_workouts: 'Search workouts',
	clear: 'Clear',
	remove_term: (label: string) => `Remove ${label}`,
	not_used: 'Not used: ',
	workout_word: (n: number) => p(n, { one: 'workout', other: 'workouts' }),
	no_match_all: 'No workout has all of these. Remove one.',
	recent: 'Recent',
	popular_lengths: 'Popular lengths',
	saved: 'Saved',
	made_by_you: 'Made by you',
	basics: 'Basics',

	/** The time-and-effort slider of the library page. */
	time_and_effort: 'Time and effort',
	how_long: 'How long',
	three_hours_or_more: '3 h or more',
	how_hard: 'How hard',

	/** When a recent workout was ridden. */
	today: 'today',
	yesterday: 'yesterday',

	/** The picture's slider before the cursor reaches the first step. */
	before_first_step: 'Before the first step',
	try_a_search: 'Try a time, like 45 min, or an effort, like easy.'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
