// SPDX-License-Identifier: Apache-2.0
/**
 * @file The names of the pages in the browser's tab.
 */

/**
 * What the browser tab, the history and a screen reader call each page. Detail pages say what
 * kind of page they are, never whose data is on it: browsers can sync their history.
 */
export const PAGE_TITLES: Readonly<Record<string, string>> = {
	'/': 'Home',
	'/activities': 'Activities',
	'/activity/[id]': 'Activity',
	'/athlete': 'Athlete',
	'/calendar': 'Calendar',
	'/chat': 'Chat',
	'/climbs': 'Climbs',
	'/climbs/[id]': 'Climb',
	'/coach': 'Coach',
	'/editor': 'Workout editor',
	'/heatmap': 'Heatmap',
	'/library': 'Library',
	'/named-climbs/[id]': 'Named climb',
	'/player': 'Train',
	'/privacy': 'Privacy',
	'/routes': 'Routes',
	'/settings': 'Settings',
	'/settings/intervals/callback': 'Intervals.icu sign-in',
	'/time-machine': 'Time machine',
	'/tracks/[id]': 'GPS track',
	'/workout/[id]': 'Workout'
};
