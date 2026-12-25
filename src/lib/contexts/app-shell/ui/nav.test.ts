// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { MORE_ITEMS, NAV_FOOTER, NAV_GROUPS, isCurrent, isMoreCurrent, type NavItem } from './nav';

describe('main navigation', () => {
	const all: readonly NavItem[] = [
		...NAV_GROUPS.flatMap((group): readonly NavItem[] => group.items),
		...NAV_FOOTER
	];

	it('lists every page once and keeps the phone tab bar to five tabs plus More', () => {
		expect(new Set(all.map((item) => item.href)).size).toBe(all.length);
		expect(all.filter((item) => item.tab).map((item) => item.label)).toEqual([
			'Home',
			'Train',
			'Library',
			'Coach',
			'Activities'
		]);
		expect(MORE_ITEMS.map((item) => item.label)).toEqual([
			'Calendar',
			'Athlete',
			'Climbs',
			'Heatmap',
			'Settings',
			'Privacy'
		]);
	});

	it('groups planning pages under Plan', () => {
		const plan = NAV_GROUPS.find((group) => group.label === 'Plan');
		expect(plan?.items.map((item) => item.href)).toEqual(['/coach', '/calendar']);
	});

	it('marks home only on the root and other links on their sub-pages too', () => {
		expect(isCurrent('/', '/')).toBe(true);
		expect(isCurrent('/library', '/')).toBe(false);
		expect(isCurrent('/climbs/abc', '/climbs')).toBe(true);
		expect(isCurrent('/climbsx', '/climbs')).toBe(false);
	});

	it('marks the link a detail page belongs to', () => {
		const owner = (pathname: string) =>
			all.filter((item) => isCurrent(pathname, item.href)).map((item) => item.label);
		expect(owner('/activity/abc')).toEqual(['Activities']);
		expect(owner('/tracks/abc')).toEqual(['Activities']);
		expect(owner('/workout/library:abc')).toEqual(['Library']);
		expect(owner('/editor')).toEqual(['Library']);
		expect(owner('/named-climbs/abc')).toEqual(['Climbs']);
		expect(owner('/chat')).toEqual(['Settings']);
		expect(isMoreCurrent('/named-climbs')).toBe(true);
	});

	it('marks More current only for pages that live in the More sheet', () => {
		expect(isMoreCurrent('/athlete')).toBe(true);
		expect(isMoreCurrent('/settings')).toBe(true);
		expect(isMoreCurrent('/coach')).toBe(false);
		expect(isMoreCurrent('/')).toBe(false);
	});
});
