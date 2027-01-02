// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app shell's words in English. This file is the contract: `Messages` is its type,
 * and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build when a
 * key is missing, extra or has the wrong arguments. Read messages through `messages()` in
 * index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { PageId } from '../nav';

const p = pluralForms('en');

export const en = {
	/** The buttons on a map. */
	zoom_in: 'Zoom in',
	/** The buttons on a map. */
	zoom_out: 'Zoom out',
	/** Every page by the name the menu gives it. */
	pages: {
		home: 'Home',
		coach: 'Coach',
		calendar: 'Calendar',
		chat: 'Chat',
		train: 'Train',
		library: 'Library',
		routes: 'Routes',
		activities: 'Activities',
		climbs: 'Climbs',
		heatmap: 'Heatmap',
		athlete: 'Athlete',
		timeMachine: 'Time machine',
		settings: 'Settings',
		privacy: 'Privacy'
	} satisfies Record<PageId, string>,

	/** Browser tab titles; page-titles.ts maps each route to one of these keys. */
	title_home: 'Home',
	title_activities: 'Activities',
	title_pool: 'At the pool',
	title_activity: 'Activity',
	title_athlete: 'Athlete',
	title_calendar: 'Calendar',
	title_chat: 'Chat',
	title_climbs: 'Climbs',
	title_climb: 'Climb',
	title_coach: 'Coach',
	title_editor: 'Workout editor',
	title_heatmap: 'Heatmap',
	title_library: 'Library',
	title_named_climb: 'Named climb',
	title_train: 'Train',
	title_privacy: 'Privacy',
	title_routes: 'Routes',
	title_settings: 'Settings',
	title_intervals_callback: 'Intervals.icu sign-in',
	title_time_machine: 'Time machine',
	title_track: 'GPS track',
	title_workout: 'Workout',

	/** The frame around every page. */
	skip_to_content: 'Skip to content',
	nav_main: 'Main',
	nav_start_page: 'Start page',
	nav_train: 'Train',
	page_switch_label: (name: string) => `${name} pages`,
	/** A copy from another phone came along with Android's backup; the link opens Settings. */
	phone_copy_found: 'Your data from your other phone is here.',
	phone_copy_open: 'Restore',
	offline_unavailable: (error: string) => `Offline support unavailable: ${error}`,
	install_app: 'Install app',
	apply_update: 'Apply update',
	update_refusal: 'A ride cockpit is open in another tab. Close the ride cockpit to update.',
	updated_other_tab: 'Updated in another tab',
	reload: 'Reload',
	/** A ride without a plan, named for its sport: "Free ride". */
	free_sport: (sport: string) => `Free ${sport.toLowerCase()}`,

	/** The Language panel in Settings. */
	language_title: 'Language',
	language_system: 'Browser default',
	language_status: (name: string) => `Language: ${name}.`,
	language_card_state: (name: string) => name,

	/** The Train sheet. */
	train_read_fail: (error: string) => `Couldn't read your plan. ${error}`,

	/** The offline notice of the shell. */
	offline: 'Offline',

	/** Failures of background work. */
	background_failed: 'Background work failed.',
	dismiss: 'Dismiss',

	/** The activity metrics strip. */
	metrics_simulated: (sport: string) => `${sport} (simulated)`,
	metrics_active_time: 'Active time',
	metrics_estimated_load: 'Estimated load',
	metrics_pace_curve: 'Pace curve',
	metrics_power_curve: 'Power curve',
	metrics_best_efforts: 'Best efforts by distance',

	/** The map background panel. The disclosure wraps the tile host in its own element. */
	basemap_title: 'Map background',
	basemap_disclosure_a: 'Loads tiles from ',
	basemap_disclosure_b: ' (it sees the map area and your IP address); cached on this device.',
	basemap_toggle: 'OpenStreetMap tiles',
	basemap_on: 'Tiles on',
	basemap_off: 'Tiles off',

	/** The color scheme panel; the scheme names are display words too. */
	color_scheme_title: 'Color scheme',
	color_scheme_status: (name: string) => `Color scheme: ${name}.`,
	scheme_system: 'Match device',
	scheme_brand: 'Brand light',
	scheme_sage: 'Sage light',
	scheme_paper: 'Warm paper',
	scheme_slate: 'Slate night',
	scheme_charcoal: 'Soft charcoal',
	scheme_dusk: 'Dusk blue',
	scheme_volt: 'Volt',
	scheme_graphite: 'Graphite mono',
	scheme_plum: 'Deep plum',

	/** Licenses & credits. */
	credits_source: 'Source',
	licenses: 'Licenses',
	credits_data: 'Map and workout data',
	credits_ported: 'Adapted code',
	credits_libraries: 'Libraries',
	credits_packages: (n: number) => p(n, { one: '1 package', other: `${n} packages` }),

	/** The Strava import and its progress bar. */
	import_title: 'Import',
	import_too_large: 'That file is larger than 256 MiB. Import a smaller one.',
	import_read_fail: (error: string) => `Cannot read that file: ${error}`,
	import_formats: 'Strava ZIP, FIT or GPX',
	import_unpacking: 'Unpacking…',
	import_reading: 'Reading…',
	import_step: (step: number, phase: string) => `Step ${step} of 2: ${phase}`,
	import_phase_reading: 'Reading activity files',
	import_phase_saving: 'Saving activities',
	import_count: (done: number, total: number) =>
		`${done} of ${total} ${p(total, { one: 'activity', other: 'activities' })}`,
	import_rate_s: (n: string) => `${n} activities/s`,
	import_rate_min: (n: number) => p(n, { one: `${n} activity/min`, other: `${n} activities/min` }),
	import_seconds_left: 'A few seconds left',
	import_about_s_left: (n: number) => `About ${n} s left`,
	import_about_min_left: (n: number) => `About ${n} min left`,
	import_about_h_left: (n: number) => `About ${n} h left`,
	import_about_h_min_left: (h: number, min: number) => `About ${h} h ${min} min left`,
	import_summary: 'Summary',
	import_view: 'View',
	import_nothing_new: 'Nothing new.',
	import_imported: (n: number) => p(n, { one: '1 imported', other: `${n} imported` }),
	import_duplicates: (n: number) =>
		p(n, { one: '1 duplicate skipped', other: `${n} duplicates skipped` }),
	import_skipped: (n: number) => p(n, { one: '1 skipped', other: `${n} skipped` }),
	import_failed: (n: number) => p(n, { one: '1 failed', other: `${n} failed` }),

	/** The map pane and the chart table. */
	map_label: 'Map',
	map_tiles_unavailable: 'Tiles unavailable, showing the offline grid',
	chart_table: (count: number) => `Table (${count})`,
	chart_date: 'Date',
	chart_duration: 'Duration',
	chart_sortable: (caption: string) => `${caption}, sortable by every column`,
	performance_chart_label: 'Performance chart',

	/** Home: the days of the week and what a day says. */
	day_today: 'Today',
	day_tomorrow: 'Tomorrow',
	day_yesterday: 'Yesterday',
	ride_what_you_like: 'Ride what you like',
	done_at: (length: string, time: string) => `${length}, done at ${time}`,
	goal_day: 'Goal day',
	done: 'Done',
	no_activity: 'No activity',
	free_day: 'Free day',
	rest_day: 'Rest day',
	line_when: (when: string, what: string) => `${when}, ${what}`,
	held_back: (when: string) => `${when}, held back`,
	missed: (when: string) => `${when}, missed`,
	nothing_recorded: (when: string) => `${when}, nothing recorded`,
	activity_word: 'activity',
	see_sport: (sport: string) => `See the ${sport.toLowerCase()}`,
	see_day: 'See the day',
	swap_today: 'Swap with today',
	see_workout: 'See the workout',
	import_sport: (sport: string) => `Import the ${sport.toLowerCase()}`,
	missed_it: 'I missed it',
	why: 'Why',
	see_plan: 'See the plan',
	add_workout: 'Add a workout',
	form_label: (word: string) => `Form: ${word}`,

	/** Home: the card of today and its buttons (ui/home/home-words.ts). */
	action_start: 'Start',
	action_pool: 'At the pool',
	type_it_in: 'Type it in',
	pick_one: 'Pick one',
	first_sport: (sport: string) => `Your first ${sport.toLowerCase()}`,
	no_plan_needed: 'No plan needed',
	action_change: 'Change',
	new_goal: 'New goal',
	sport_anyway: (sport: string) => `${sport} anyway`,
	sport_easy: (sport: string) => `${sport} easy`,
	goal_days: (n: number) => p(n, { one: '1 day', other: `${n} days` }),

	/** The Home route itself. */
	loading: 'Loading…',
	what_plan: 'your plan',
	what_week: 'your week',
	what_activities: 'your activities',
	what_form: 'your form',
	read_fail: (what: string, error: string) => `Couldn't read ${what}. ${error}`,
	week_not_in_calendar: 'This week is not in the calendar.',
	open_data_fail: (error: string) => `Couldn't open your data. ${error}`,
	swapped: 'Swapped',
	undone: 'Undone',
	save_fail: (error: string) => `Couldn't save the change. ${error}`,
	open_page_fail: (error: string) => `Couldn't open that page. Try again. ${error}`,
	this_week: 'This week',
	undo: 'Undo',
	goal_word: 'Goal',
	make_plan: 'Make a plan',
	old_rides: 'Old rides',
	add_them: 'Add them',
	last_sport: (sport: string) => `Last ${sport.toLowerCase()}`,

	/** The error page. */
	error_not_found: 'Page not found',
	error_went_wrong: 'Something went wrong',
	error_load_failed: 'This page could not be loaded.',
	error_offline: 'You appear to be offline. Reconnect to your network, then reload.',
	error_address: 'The address may be wrong, or the app may need a reload.',

	/** The Settings page: its cards, kept rows and panel titles. */
	connecting: 'Connecting…',
	settings_storage: 'Storage',
	settings_analysis: 'Analysis',
	settings_snapshots: 'Snapshots',
	settings_doubles: 'Double activities',
	settings_bike_weight: 'Bike weight',
	settings_bike: 'Bike',
	cant_read: 'Can’t read',
	settings_status: 'Status',
	settings_devices: 'Devices',
	devices_more: (n: number) => p(n, { one: '1 more', other: `${n} more` }),
	devices_none: 'Bluetooth or simulator',
	action_add: 'Add',
	settings_files: 'Files',
	settings_permissions: 'Permissions',
	action_open: 'Open',
	activities_word: (n: number) => p(n, { one: 'activity', other: 'activities' }),
	erase_local_data: 'Erase local data',
	settings_backups: 'Backups',
	action_connect: 'Connect',
	action_turn_on: 'Turn on',
	action_back_up: 'Back up',
	action_export: 'Export',
	backups_state: 'A file you keep',
	climbs_state: 'A CSV file you keep',
	settings_licenses_credits: 'Licenses & credits',
	open_chat: 'Open chat',

	/** The Intervals.icu sign-in callback. */
	callback_finishing: 'Finishing the sign-in with Intervals.icu…',
	callback_cancelled: 'The sign-in was cancelled on Intervals.icu. Nothing was connected.',
	callback_connected: (name: string) => `Connected to Intervals.icu as ${name}.`,
	callback_back: 'Back to Settings',
	callback_try_again: 'to try again.'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
