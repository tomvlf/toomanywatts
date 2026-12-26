// SPDX-License-Identifier: Apache-2.0
/**
 * @file Searches and sorts the climbs.
 */

import { plainWords, type AtlasClimb } from '../../../application/dto';
import { nameOf } from './words';

/** The tabs with their names. */
export const TABS = [
	['yours', 'Yours'],
	['open', 'To ride'],
	['all', 'All']
] as const;
/** One of the tabs. */
export type Tab = (typeof TABS)[number][0];

/** Metres climbed; -1 when unknown, so those come last. */
const up = (climb: AtlasClimb) => climb.gainM ?? -1;
/** Tells which of two climbs comes first. */
type Order = (a: AtlasClimb, b: AtlasClimb) => number;
/** The most metres climbed first. */
const mostUp: Order = (a, b) => up(b) - up(a);
/** Unknown dates, gains and grades come last in every order. */
export const SORTS = {
	recent: ['Recent', (a, b) => (b.lastMs ?? -1) - (a.lastMs ?? -1) || mostUp(a, b)],
	often: ['Most ridden', (a, b) => b.rides - a.rides || mostUp(a, b)],
	steep: ['Steepest', (a, b) => (b.avgGrade ?? -1) - (a.avgGrade ?? -1)],
	long: ['Longest', (a, b) => b.lengthM - a.lengthM],
	high: ['Most metres up', mostUp],
	name: ['A to Z', (a, b) => nameOf(a).localeCompare(nameOf(b), 'en')]
} as const satisfies Record<string, readonly [string, Order]>;
/** One of the orders. */
export type SortKey = keyof typeof SORTS;

/** The climbs in the chosen order. */
export const sortClimbs = (climbs: readonly AtlasClimb[], key: SortKey) =>
	[...climbs].sort(SORTS[key][1]);

/** What the list shows; the page keeps it, so coming back shows the same. */
export type Find = Readonly<{ text: string; tab: Tab; sort: SortKey }>;

/**
 * The words look everywhere, so a tab never hides the answer; without words the tab decides.
 * The climbs on the athlete's list come first among those to ride.
 */
export function findClimbs(climbs: readonly AtlasClimb[], { text, tab, sort }: Find): AtlasClimb[] {
	const words = plainWords(text).split(/\s+/).filter(Boolean);
	const found = words.length
		? climbs.filter((climb) => words.every((word) => climb.words.includes(word)))
		: climbs.filter(({ rides }) => tab === 'all' || (tab === 'yours') === rides > 0);
	const sorted = sortClimbs(found, sort);
	if (words.length || tab !== 'open') return sorted;
	return [...sorted.filter(({ wished }) => wished), ...sorted.filter(({ wished }) => !wished)];
}
