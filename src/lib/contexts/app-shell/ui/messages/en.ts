// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app shell's words in English. This file is the contract: `Messages` is its type,
 * and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build when a
 * key is missing, extra or has the wrong arguments. Read messages through `messages()` in
 * index.ts, never by importing this file directly.
 */

import type { PageId } from '../nav';

export const en = {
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
	language_card_state: (name: string) => name
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
