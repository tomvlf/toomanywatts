// SPDX-License-Identifier: Apache-2.0
/**
 * @file The names of the pages in the browser's tab.
 */

import type { Messages } from './messages';

/**
 * What the browser tab, the history and a screen reader call each page, as a key into the
 * messages catalog so the tab speaks the active language. Detail pages say what kind of page
 * they are, never whose data is on it: browsers can sync their history.
 */
export const PAGE_TITLES: Readonly<Record<string, keyof Messages>> = {
	'/': 'title_home',
	'/activities': 'title_activities',
	'/activities/swim': 'title_swim',
	'/activity/[id]': 'title_activity',
	'/athlete': 'title_athlete',
	'/calendar': 'title_calendar',
	'/chat': 'title_chat',
	'/climbs': 'title_climbs',
	'/climbs/[id]': 'title_climb',
	'/coach': 'title_coach',
	'/editor': 'title_editor',
	'/heatmap': 'title_heatmap',
	'/library': 'title_library',
	'/named-climbs/[id]': 'title_named_climb',
	'/player': 'title_train',
	'/pool/[id]': 'title_pool',
	'/privacy': 'title_privacy',
	'/routes': 'title_routes',
	'/settings': 'title_settings',
	'/settings/intervals/callback': 'title_intervals_callback',
	'/time-machine': 'title_time_machine',
	'/tracks/[id]': 'title_track',
	'/workout/[id]': 'title_workout'
};
