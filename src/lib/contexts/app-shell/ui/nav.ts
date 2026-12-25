// SPDX-License-Identifier: Apache-2.0

/** Main navigation: grouped for the desktop sidebar; `tab` items form the phone tab bar. */
export const NAV_GROUPS = [
	{
		label: 'Train',
		items: [
			{ href: '/', label: 'Home', icon: 'home', tab: true },
			{ href: '/player', label: 'Train', icon: 'train', tab: true },
			{ href: '/library', label: 'Library', icon: 'library', tab: true }
		]
	},
	{
		label: 'Plan',
		items: [
			{ href: '/coach', label: 'Coach', icon: 'coach', tab: true },
			{ href: '/calendar', label: 'Calendar', icon: 'calendar', tab: false }
		]
	},
	{
		label: 'Analyse',
		items: [
			{ href: '/activities', label: 'Activities', icon: 'activities', tab: true },
			{ href: '/athlete', label: 'Athlete', icon: 'athlete', tab: false },
			{ href: '/climbs', label: 'Climbs', icon: 'climbs', tab: false },
			{ href: '/heatmap', label: 'Heatmap', icon: 'heatmap', tab: false }
		]
	}
] as const;

/** Pinned to the bottom of the sidebar; on phones they live in the More sheet. */
export const NAV_FOOTER = [
	{ href: '/settings', label: 'Settings', icon: 'settings', tab: false },
	{ href: '/privacy', label: 'Privacy', icon: 'privacy', tab: false }
] as const;

/** One navigation link. */
export type NavItem = (typeof NAV_GROUPS)[number]['items'][number] | (typeof NAV_FOOTER)[number];
/** The icon names navigation links use. */
export type NavIcon = NavItem['icon'];

/** Links that do not fit the phone tab bar, in sidebar order. */
export const MORE_ITEMS: readonly NavItem[] = [
	...NAV_GROUPS.flatMap((group) => group.items.filter((item) => !item.tab)),
	...NAV_FOOTER
];

/** Pages outside the navigation, under the link they belong to. */
const BELONGS: Readonly<Record<string, readonly string[]>> = {
	'/library': ['/workout', '/editor'],
	'/activities': ['/activity', '/tracks'],
	'/climbs': ['/named-climbs'],
	'/settings': ['/chat']
};
const within = (pathname: string, href: string) =>
	pathname === href || pathname.startsWith(`${href}/`);

/** Home matches only itself; every other link also owns its sub-pages and the pages under it. */
export const isCurrent = (pathname: string, href: string) =>
	href === '/'
		? pathname === '/'
		: [href, ...(BELONGS[href] ?? [])].some((owned) => within(pathname, owned));

/** The More tab is current when the page lives in the More sheet. */
export const isMoreCurrent = (pathname: string) =>
	MORE_ITEMS.some((item) => isCurrent(pathname, item.href));
