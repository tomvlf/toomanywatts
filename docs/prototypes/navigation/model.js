// SPDX-License-Identifier: Apache-2.0
// The menus to choose from, as data: index.html draws them and counts taps from the same lists.
globalThis.NAV = (() => {
	const PAGES = {
		home: 'Home',
		train: 'Train',
		library: 'Library',
		coach: 'Coach',
		calendar: 'Calendar',
		activities: 'Activities',
		climbs: 'Climbs',
		heatmap: 'Heatmap',
		athlete: 'Athlete',
		compare: 'Compare',
		settings: 'Settings',
		chat: 'Chat',
		privacy: 'Privacy'
	};
	const ACTIVITIES = { pages: ['activities', 'climbs', 'heatmap'] };
	const COACH = { pages: ['coach', 'calendar'], side: ['chat'] };
	const ATHLETE = { pages: ['athlete', 'compare'], side: ['settings'] };
	const HOME = { pages: ['home'] };
	const TRAIN = { pages: ['train', 'library'] };
	const FIVE = [HOME, COACH, TRAIN, ACTIVITIES, ATHLETE];
	const MENUS = [
		{
			id: 'today',
			name: 'Now',
			line: 'Five tabs and More',
			good: 'You know it. Library is one tap.',
			bad: 'Six tabs wide, and More mixes Calendar with Privacy.',
			tabs: [
				HOME,
				{ pages: ['train'] },
				{ pages: ['library'] },
				{ pages: ['coach'] },
				{ pages: ['activities'] }
			],
			more: ['calendar', 'athlete', 'compare', 'climbs', 'heatmap', 'settings', 'privacy']
		},
		{
			id: 'switch-on-top',
			name: 'Switch on top',
			line: 'Five tabs; related pages in a switch above the page',
			good: 'You always see which pages belong together. Every tab is a page you know.',
			bad: 'Library takes two taps. The switch costs 52 px of height.',
			tabs: FIVE
		},
		{
			id: 'row-above-the-bar',
			name: 'Row above the bar',
			line: 'The same five; the switch sits by your thumb',
			good: 'Everything is in reach of one hand.',
			bad: 'Two rows at the bottom look busier, and a tap can land on the wrong one.',
			tabs: FIVE,
			row: true
		},
		{
			id: 'big-train',
			name: 'Big Train button',
			line: 'Train opens a choice: today’s ride, free ride or Library',
			good: 'Starting a ride stands out.',
			bad: 'Starting always takes one more tap, and Home already has Start.',
			tabs: FIVE,
			big: true
		},
		{
			id: 'library-stays',
			name: 'Library stays',
			line: 'Library keeps its tab; Athlete is a round button on Home',
			good: 'Library is one tap, as now.',
			bad: 'Athlete and Compare are only reached through Home.',
			tabs: [
				{ pages: ['home'], side: ['settings', 'athlete'] },
				{ pages: ['train'] },
				{ pages: ['library'] },
				COACH,
				ACTIVITIES
			],
			under: { athlete: ['athlete', 'compare'] }
		}
	];
	/** The tab a page belongs to; -1 for a page that More holds. */
	const tabOf = (menu, page) => {
		const owner = {
			workout: 'library',
			activity: 'activities',
			privacy: 'settings',
			compare: 'athlete'
		};
		const at = (id) =>
			menu.tabs.findIndex(({ pages, side = [] }) => pages.includes(id) || side.includes(id));
		for (let id = page; id; id = owner[id]) if (at(id) >= 0) return at(id);
		return -1;
	};
	/** Taps to a page when you stand in another tab. */
	const taps = (menu, page) => {
		if (menu.more) return menu.more.includes(page) ? 2 : page === 'chat' ? 4 : 1;
		if (menu.big && (page === 'train' || page === 'library')) return 2;
		if (page === 'privacy') return taps(menu, 'settings') + 1;
		const tab = menu.tabs[tabOf(menu, page)];
		if (tab.pages[0] === page) return 1;
		if (menu.under && page === 'compare') return 3;
		return 2;
	};
	return { PAGES, MENUS, tabOf, taps };
})();
