// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says things about climbs in words.
 */

import { formatMetres } from '$lib/shared-kernel/units';
import type { AtlasClimb } from '../../../application/dto';
import { percent } from '../palette';
import { messages } from '../../messages';

/** The name of a climb, or that it has none. */
export const nameOf = ({ name }: Pick<AtlasClimb, 'name'>) => name ?? messages().unnamed_climb;

/** Under the name: "1.6 km, 4.1%, from Bédoin"; an unknown grade is left out. */
export const factsOf = ({ lengthM, avgGrade, side }: AtlasClimb) =>
	[formatMetres(lengthM), avgGrade === null ? null : percent(avgGrade), side]
		.filter(Boolean)
		.join(', ');

/** "1 climb here", "12 climbs here". */
export const countHere = (count: number) => {
	const m = messages();
	return count ? m.climbs_here(count) : m.no_climbs_here;
};

/** "3 of 12 ridden"; one climb says it in words. */
export function riddenOf(climbs: readonly AtlasClimb[]): string {
	const m = messages();
	const ridden = climbs.filter(({ rides }) => rides > 0).length;
	if (climbs.length === 1) return ridden ? m.ridden : m.not_ridden_yet;
	return m.ridden_of(ridden, climbs.length);
}
