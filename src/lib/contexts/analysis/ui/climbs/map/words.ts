// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says things about climbs in words.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { formatMetres } from '$lib/shared-kernel/units';
import type { AtlasClimb } from '../../../application/dto';
import { percent } from '../palette';

/** The name of a climb, or that it has none. */
export const nameOf = ({ name }: Pick<AtlasClimb, 'name'>) => name ?? 'Unnamed climb';

/** Under the name: "1.6 km, 4.1%, from Bédoin"; an unknown grade is left out. */
export const factsOf = ({ lengthM, avgGrade, side }: AtlasClimb) =>
	[formatMetres(lengthM), avgGrade === null ? null : percent(avgGrade), side]
		.filter(Boolean)
		.join(', ');

/** "1 climb here", "12 climbs here". */
export const countHere = (count: number) =>
	count ? `${formatNumber(count)} ${count === 1 ? 'climb' : 'climbs'} here` : 'No climbs here';

/** "3 of 12 ridden"; one climb says it in words. */
export function riddenOf(climbs: readonly AtlasClimb[]): string {
	const ridden = climbs.filter(({ rides }) => rides > 0).length;
	if (climbs.length === 1) return ridden ? 'Ridden' : 'Not ridden yet';
	return `${formatNumber(ridden)} of ${formatNumber(climbs.length)} ridden`;
}
