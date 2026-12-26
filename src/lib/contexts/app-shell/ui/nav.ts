// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app's menu: which pages exist, how they are grouped, and which one is on screen.
 */

/** Every page the navigation links to, under the name and icon it has everywhere. */
export const PAGES = {
	home: { href: '/', label: 'Home' },
	coach: { href: '/coach', label: 'Coach' },
	calendar: { href: '/calendar', label: 'Calendar' },
	chat: { href: '/chat', label: 'Chat' },
	train: { href: '/player', label: 'Train' },
	library: { href: '/library', label: 'Library' },
	routes: { href: '/routes', label: 'Routes' },
	activities: { href: '/activities', label: 'Activities' },
	climbs: { href: '/climbs', label: 'Climbs' },
	heatmap: { href: '/heatmap', label: 'Heatmap' },
	athlete: { href: '/athlete', label: 'Athlete' },
	timeMachine: { href: '/time-machine', label: 'Time machine' },
	settings: { href: '/settings', label: 'Settings' },
	privacy: { href: '/privacy', label: 'Privacy' }
} as const;
/** The short name of a page in the menu. */
export type PageId = keyof typeof PAGES;

/**
 * One tab of the tab bar, one block of the sidebar. The first page is the one the tab opens; a
 * switch above the page leads to the others, with a round button for each page in `side`.
 */
export type NavGroup = Readonly<{ pages: readonly PageId[]; side: readonly PageId[] }>;

/** The five tabs in order. Train has no switch: its button opens a sheet with all its pages. */
export const NAV_GROUPS = [
	{ pages: ['home'], side: [] },
	{ pages: ['coach', 'calendar'], side: ['chat'] },
	{ pages: ['train', 'library', 'routes'], side: [] },
	{ pages: ['activities', 'climbs', 'heatmap'], side: [] },
	{ pages: ['athlete', 'timeMachine'], side: ['settings'] }
] as const satisfies readonly NavGroup[];

/** Pinned to the bottom of the sidebar; on phones Settings holds Privacy. */
export const NAV_FOOTER = ['settings', 'privacy'] as const satisfies readonly PageId[];

/** Pages outside the navigation, under the page they belong to. */
const BELONGS: Partial<Record<PageId, readonly string[]>> = {
	library: ['/workout', '/editor'],
	activities: ['/activity', '/tracks'],
	climbs: ['/named-climbs']
};
/** Whether an address is this page or lies under it. */
const within = (pathname: string, href: string) =>
	pathname === href || pathname.startsWith(`${href}/`);

/** Home matches only itself; every other page also owns its sub-pages and the pages under it. */
export const isCurrent = (pathname: string, id: PageId) =>
	id === 'home'
		? pathname === '/'
		: [PAGES[id].href, ...(BELONGS[id] ?? [])].some((owned) => within(pathname, owned));

/** Whether a tab holds the page on screen. Privacy is reached through Settings. */
export const holds = ({ pages, side }: NavGroup, pathname: string) =>
	[...pages, ...side].some((id) => isCurrent(pathname, id)) ||
	(side.includes('settings') && isCurrent(pathname, 'privacy'));

/**
 * The group whose switch stands above this page: null on a page of its own, on a page under
 * another (those have a Back button) and on Train's pages.
 */
export function switchFor(pathname: string): NavGroup | null {
	const group = NAV_GROUPS.find(({ pages }: NavGroup) =>
		pages.some((id) => PAGES[id].href === pathname)
	);
	if (!group || group.pages[0] === 'train') return null;
	return group.pages.length > 1 || group.side.length ? group : null;
}
