// SPDX-License-Identifier: Apache-2.0
/**
 * @file Searches and sorts the climbs.
 */

import { plainWords, type AtlasClimb } from '../../../application/dto';
import { nameOf } from './words';
import { messages, type Messages } from '../../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
/** Read a word when it is shown, so a language switch re-mounts with the new words. */
const w = (key: Word): string => messages()[key];

/** The tabs with their names; each name is read when shown. */
export const TABS = [
	{
		id: 'yours',
		get name() {
			return w('yours');
		}
	},
	{
		id: 'open',
		get name() {
			return w('to_ride');
		}
	},
	{
		id: 'all',
		get name() {
			return w('all');
		}
	}
] as const;
/** One of the tabs. */
export type Tab = (typeof TABS)[number]['id'];

/** Metres climbed; -1 when unknown, so those come last. */
const up = (climb: AtlasClimb) => climb.gainM ?? -1;
/** Tells which of two climbs comes first. */
type Order = (a: AtlasClimb, b: AtlasClimb) => number;
/** The most metres climbed first. */
const mostUp: Order = (a, b) => up(b) - up(a);
/** Unknown dates, gains and grades come last in every order; each name is read when shown. */
export const SORTS = {
	recent: {
		get name() {
			return w('sort_recent');
		},
		compare: (a: AtlasClimb, b: AtlasClimb) => (b.lastMs ?? -1) - (a.lastMs ?? -1) || mostUp(a, b)
	},
	often: {
		get name() {
			return w('sort_most_ridden');
		},
		compare: (a: AtlasClimb, b: AtlasClimb) => b.rides - a.rides || mostUp(a, b)
	},
	steep: {
		get name() {
			return w('sort_steepest');
		},
		compare: (a: AtlasClimb, b: AtlasClimb) => (b.avgGrade ?? -1) - (a.avgGrade ?? -1)
	},
	long: {
		get name() {
			return w('sort_longest');
		},
		compare: (a: AtlasClimb, b: AtlasClimb) => b.lengthM - a.lengthM
	},
	high: {
		get name() {
			return w('sort_most_metres_up');
		},
		compare: mostUp
	},
	name: {
		get name() {
			return w('sort_a_to_z');
		},
		compare: (a: AtlasClimb, b: AtlasClimb) => nameOf(a).localeCompare(nameOf(b), 'en')
	}
} satisfies Record<string, { readonly name: string; compare: Order }>;
/** One of the orders. */
export type SortKey = keyof typeof SORTS;

/** The climbs in the chosen order. */
export const sortClimbs = (climbs: readonly AtlasClimb[], key: SortKey) =>
	[...climbs].sort(SORTS[key].compare);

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
