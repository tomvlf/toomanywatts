// SPDX-License-Identifier: Apache-2.0
/**
 * @file The riding context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 *
 * The ride screen is performance-critical: read `messages()` once at component init or inside
 * the exported function bodies of the view modules (they run once per recorded second), never
 * per animation frame.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { IndoorControl } from '$lib/shared-kernel/sports';

const p = pluralForms('en');

export const en = {
	/** Each trainer control as the cockpit names it, with its unit. */
	control_labels: {
		erg: 'ERG (W)',
		resistance: 'Resistance (%)',
		slope: 'Slope (%)',
		speed: 'Speed (km/h)',
		incline: 'Incline (%)'
	} satisfies Record<IndoorControl, string>,

	/** The note line of the ride screen. */
	note_low_cadence: 'Low cadence: light resistance until you pedal above 60 rpm.',
	note_pedal_resume: 'Pedal ≥ 60 rpm to resume ERG',
	note_waiting_gps: 'Waiting for GPS',
	note_auto_paused: 'Auto-paused',
	note_erg_off: 'ERG off: you set the resistance.',
	trainer_refused: (error: string) => `Trainer: ${error}`,
	shifting_refused: (error: string) => `Shifting refused: ${error}`,
	gears_lowest: 'Lowest gear: there is no easier one.',
	gears_highest: 'Highest gear: there is no harder one.',

	/** The words a target reads with. */
	of: 'of',
	watts: 'watts',
	min_km: 'min/km',
	per_km: '/km',
	threshold_word: 'threshold',
	ftp: 'FTP',
	under: 'under',
	over: 'over',
	faster: 'faster',
	slower: 'slower',

	/** The title of the current step and the line under it. */
	step_of: (index: number, count: number) => `Step ${index} of ${count}`,
	interval_of: (interval: number | null, work: number) => `Interval ${interval} of ${work}`,
	step_easy: 'Easy',
	warmup: 'Warm-up',
	cooldown: 'Cool-down',
	then_finish: 'then Finish',
	then_target: (target: string) => `then ${target}`,
	then_ramp: (from: number, to: number) => `then ${from} to ${to} W`,
	workout_done: 'Workout done',
	course_done: 'Course done',
	keep_riding_or_finish: 'Keep riding or finish',
	free_ride: 'Free ride',
	free_run: 'Free run',
	free_row: 'Free row',
	outside: 'Outside',

	/** The buttons of the ride screen. */
	back: 'Back',
	skip: 'Skip',
	one_minute_more: 'One minute more',
	plus_one_min: '+1 min',
	pause: 'Pause',
	finish: 'Finish',
	map: 'Map',
	easier_gear: 'Easier gear',
	harder_gear: 'Harder gear',
	less: 'Less',
	more: 'More',

	/** The sliders of the ride screen. */
	intensity: 'Intensity',
	resistance: 'Resistance',
	slope_felt: 'Slope felt',

	/** The figures row. */
	figure_cadence: 'Cadence',
	figure_split: '/500 m',
	figure_strokes: 'Strokes',
	figure_heart: 'Heart',
	figure_time: 'Time',
	figure_to_go: 'To go',
	figure_power: 'Power',
	figure_speed: 'Speed',
	figure_gear: 'Gear',

	/** The ride region and the pause panel. */
	live_ride: 'Live ride',
	ride_paused: 'Ride paused',
	paused: 'Paused',
	discard_and_leave_question: 'Discard this ride and leave?',
	discard_ride_question: 'Discard this ride?',
	sensors_options: 'Sensors and options',
	keep_riding: 'Keep riding',
	discard_and_leave: 'Discard and leave',
	discard: 'Discard',
	resume: 'Resume',

	/** The finish screen. */
	average: (value: string) => `${value} average`,
	on_target: (count: number, total: number) => `${count} of ${total} on target`,
	figure_distance: 'Distance',
	figure_load: 'Load',
	figure_normalized_power: 'Normalized power',
	figure_climbed: 'Climbed',
	skipped: 'Skipped',
	unfinished: 'Unfinished',
	on_target_word: 'On target',
	interval_n: (n: number) => `Interval ${n}`,
	prescription: (target: string, length: string) => `${target} for ${length}`,
	your_ride: 'Your ride',
	retry_save: 'Retry save',
	save_ride: 'Save ride',
	keep: 'Keep',

	/** Rides a closed tab left unsaved. */
	unsaved_rides: (n: number) => p(n, { one: 'An unsaved ride', other: 'Unsaved rides' }),
	ride_detail: (when: string, elapsed: string, simulated: boolean) =>
		`, started ${when}: ${elapsed} recorded${simulated ? ', simulated' : ''}`,
	confirm_discard: 'Confirm discard',
	discard_for_good: 'Discard for good?',
	yes_discard: 'Yes, discard',
	keep_it: 'Keep it',
	save_this_ride: 'Save this ride',

	/** The bike weight field in Settings. */
	bike_weight: 'Bike weight (kg)',
	save: 'Save',
	bike_weight_saved: (kg: number) => `Bike weight ${kg} kg saved on this device.`,
	cannot_read_bike_weight: (error: string) => `Cannot read the bike weight: ${error}`,

	/** The session's own status and error words; the reason stays the engine's English. */
	cannot_start: (reason: string) => `Cannot start: ${reason}`,
	recording_without_workout: (error: string) => `Recording without workout steps: ${error}`,
	recording_without_course: (error: string) => `Recording without the course: ${error}`,
	recording_without_shifting: (error: string) => `Recording without virtual shifting: ${error}`,
	cannot_finish: (reason: string) => `Cannot finish: ${reason}`,
	cannot_open_saved: (reason: string) => `Cannot open saved activity: ${reason}`,
	accepted: (label: string, target: number) => `Accepted: ${label} ${target}`,
	control_failed: (reason: string) => `Control failed: ${reason}`,
	cannot_pause: (reason: string) => `Cannot pause: ${reason}`,
	cannot_resume: (reason: string) => `Cannot resume: ${reason}`,
	cannot_pause_gps: (reason: string) => `Cannot pause GPS: ${reason}`,
	cannot_resume_gps: (reason: string) => `Cannot resume GPS: ${reason}`,

	/** The start shelf and the sensors-and-options sheet of the player page. */
	cockpit_title: (sport: string) => `${sport} cockpit`,
	simulator: 'Simulator',
	no_sensors: 'No sensors',
	checking_session: 'Checking your planned session...',
	loading_rides: 'Loading your rides...',
	loading: 'Loading…',
	cannot_load_shelf: (reason: string) => `Cannot load the start shelf: ${reason}`,
	session_not_recommended: 'This session is no longer today’s recommendation.',
	enter_positive_pace: 'Enter a positive pace as m:ss.',
	enter_positive_ftp: 'Enter a positive FTP in watts.',
	enter_positive_hr: 'Enter a positive threshold heart rate in bpm.',
	sound_unavailable: (reason: string) => `Sound is unavailable here: ${reason}`,
	live_map: 'Live map of the recording',
	close: 'Close',
	up_next: 'Up next',
	sensors_options_label: (label: string) => `Sensors and options: ${label}`,
	start_named: (name: string) => `Start ${name}`,
	sport: 'Sport',

	/** The options sheet. */
	sensor_names: {
		simulator: 'Simulator',
		ftms: 'Smart trainer (FTMS)',
		'ant-fec': 'ANT+ dongle',
		hrs: 'Heart rate strap',
		cscs: 'Speed / cadence sensor',
		cps: 'Power meter',
		rscs: 'Running footpod',
		obc: 'Controller'
	},
	no_sensor_connected: 'No sensor connected.',
	disconnect: 'Disconnect',
	disconnected: 'Disconnected.',
	course: 'Course',
	virtual_shifting: 'Virtual shifting',
	body_weight: 'Body weight (kg)',
	sound_cues: 'Sound cues',
	keep_screen_on: 'Keep screen on',
	threshold_pace_field: 'Threshold pace (m:ss/km)',
	ftp_field: 'FTP (W)',
	placeholder_pace: 'm:ss',
	placeholder_watts: 'Watts',
	threshold_hr_field: 'Threshold heart rate (bpm)',
	trainer_holds: 'Trainer holds the target',
	control: 'Control',
	select_control: 'Select control',
	target: 'Target',
	apply_target: 'Apply target',
	threshold_pace: 'Threshold pace',

	/** The shelf's records and its loading notices. */
	today_line: (length: string) => `Today, ${length}`,
	planned_sport: (sport: string) => `Planned ${sport}`,
	course_line: (km: string, grade: string) => `${km} km at ${grade}%`,
	free_sport: (sport: string) => `Free ${sport.toLowerCase()}`,
	indoor: 'Indoor',
	gps_on: 'GPS on',
	cannot_read_planned: 'Cannot read your planned session.',
	cannot_read_workout: 'Cannot read the workout.',
	cannot_load_workout: 'Cannot load the workout.',
	cannot_load_course: 'Cannot load the course.',
	cannot_list_courses: 'Cannot list courses.',

	/** Getting a ride ready. */
	plan_changed: 'The planned workout has changed.',
	cannot_ride_course: (error: string) =>
		`Cannot ride this course: ${error} Choose another course or ride free.`,
	enter_weight: 'Enter your body weight in kg to shift virtual gears, or turn shifting off.',
	cannot_save_weight: (error: string) => `Cannot save your body weight: ${error}`,
	cannot_read_weight: (error: string) => `Cannot read your weight: ${error}`,
	cannot_read_thresholds: (reason: string) => `Cannot read your saved thresholds: ${reason}`,
	cannot_list_courses_with: (error: string) => `Cannot list courses: ${error}`,
	cannot_look_unsaved: (reason: string) => `Cannot look for unsaved rides: ${reason}`,
	cannot_save_unsaved: (reason: string) => `Cannot save the unsaved ride: ${reason}`,
	cannot_discard_unsaved: (reason: string) => `Cannot discard the unsaved ride: ${reason}`
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
