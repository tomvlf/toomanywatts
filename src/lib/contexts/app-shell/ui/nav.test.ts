// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { en } from './messages/en';
import { NAV_FOOTER, NAV_GROUPS, PAGES, holds, isCurrent, switchFor, type PageId } from './nav';

const ids = Object.keys(PAGES) as PageId[];
/** The first page of each tab that lights up. */
const lit = (pathname: string) =>
	NAV_GROUPS.filter((group) => holds(group, pathname)).map(({ pages }) => pages[0]);

describe('main navigation', () => {
	it('has five tabs, and every page in one of them or under Settings', () => {
		expect(NAV_GROUPS.map(({ pages }) => en.pages[pages[0]])).toEqual([
			'Home',
			'Coach',
			'Train',
			'Activities',
			'Athlete'
		]);
		const linked = [...NAV_GROUPS.flatMap(({ pages, side }) => [...pages, ...side]), ...NAV_FOOTER];
		expect([...new Set(linked)].sort()).toEqual([...ids].sort());
	});

	it('lights exactly one tab on every page of the navigation', () => {
		for (const id of ids) expect(lit(PAGES[id].href), id).toHaveLength(1);
		expect(lit('/calendar')).toEqual(['coach']);
		expect(lit('/chat')).toEqual(['coach']);
		expect(lit('/library')).toEqual(['train']);
		expect(lit('/routes')).toEqual(['train']);
		expect(lit('/heatmap')).toEqual(['activities']);
		expect(lit('/privacy')).toEqual(['athlete']);
		expect(lit('/time-machine')).toEqual(['athlete']);
	});

	it('marks the page a detail page belongs to', () => {
		const owner = (pathname: string) => ids.filter((id) => isCurrent(pathname, id));
		expect(owner('/activity/abc')).toEqual(['activities']);
		expect(owner('/tracks/abc')).toEqual(['activities']);
		expect(owner('/workout/library:abc')).toEqual(['library']);
		expect(owner('/editor')).toEqual(['library']);
		expect(owner('/climbs/abc')).toEqual(['climbs']);
		expect(owner('/named-climbs/abc')).toEqual(['climbs']);
		expect(owner('/climbsx')).toEqual([]);
		expect(owner('/')).toEqual(['home']);
	});

	it('puts a switch above pages with company, not above detail pages or Train', () => {
		expect(switchFor('/calendar')?.pages).toEqual(['coach', 'calendar']);
		expect(switchFor('/climbs')?.pages).toEqual(['activities', 'climbs', 'heatmap']);
		expect(switchFor('/time-machine')).toEqual({
			pages: ['athlete', 'timeMachine'],
			side: ['settings']
		});
		for (const alone of [
			'/',
			'/player',
			'/library',
			'/routes',
			'/climbs/abc',
			'/activity/abc',
			'/chat'
		])
			expect(switchFor(alone), alone).toBeNull();
	});
});
