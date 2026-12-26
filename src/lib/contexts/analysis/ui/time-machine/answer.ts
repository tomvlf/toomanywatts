// SPDX-License-Identifier: Apache-2.0
// The three lines of words for each tab of the Time machine, in place of the old score. Ported
// from docs/prototypes/time-machine/tm.js and the plan's section 6.2: the words say who wins, on
// every tab, and a missing value shows `--`, never a zero.

import { formatClock } from '$lib/shared-kernel/units';
import type { Hold, Place } from '../../application/queries/time-machine';
import { durationText, holdText, placeText, type Row } from './words';

/** The words on the picture: a line, the big answer, and the lines under it. */
export type Words = Readonly<{ line: string; big: string; more: readonly string[] }>;
/** What is shown for a missing value. */
const NONE = '--';

/** Today's load for the bottles: taller is fitter, fuller is fresher. */
export type DayLoad = Readonly<{ fitness: number | null; form: number | null }>;

/** Numbers: who is stronger, and how many of the comparable numbers are better. */
export function numbersWords(rows: readonly Row[], than: string): Words {
	const line = `Today or ${than}`;
	const comparable = rows.filter((row) => row.both);
	if (!comparable.length) return { line, big: NONE, more: [] };
	const won = comparable.filter((row) => row.won === 'now').length;
	const lost = comparable.filter((row) => row.won === 'then').length;
	if (won === lost) return { line, big: 'As strong', more: [] };
	const big = won > lost ? 'Stronger now' : 'Stronger then';
	return { line, big, more: [`${Math.max(won, lost)} of ${comparable.length} numbers better`] };
}

/** Climbs and races: the place, and the gap in whole seconds. */
export function climbWords(
	place: Place,
	now: number | null,
	then: number | null,
	todaysWeight: boolean
): Words {
	const more = [`${placeText(place)}${todaysWeight ? ', with today’s weight' : ''}`];
	if (now === null || then === null) return { line: place.name, big: NONE, more };
	const gap = Math.round(then) - Math.round(now);
	const big = !gap ? 'As fast' : `${formatClock(Math.abs(gap))} ${gap > 0 ? 'faster' : 'slower'}`;
	return { line: place.name, big, more };
}

/**
 * How long: the effort, and how much longer or shorter today is. The shown texts are compared
 * first, so "As long" never stands next to two different times; an end only known as under or
 * over gives "Longer now" or "Longer then" without a number.
 */
export function longWords(
	effort: string,
	band: string,
	now: Hold | null,
	then: Hold | null,
	than: string
): Words {
	const line = `${effort}, ${band.toLowerCase()}`;
	const more = [`Than ${than}, estimate`];
	if (then === null || now === null) return { line, big: NONE, more };
	// Compare the shown texts first, so "As long" never stands next to two different times.
	if (holdText(now) === holdText(then)) return { line, big: 'As long', more };
	if (now.kind !== 'about' || then.kind !== 'about')
		return { line, big: `Longer ${now.seconds > then.seconds ? 'now' : 'then'}`, more };
	const gap = Math.abs(now.seconds - then.seconds);
	const big = `${durationText(gap)} ${now.seconds > then.seconds ? 'longer' : 'shorter'}`;
	return { line, big, more };
}

/** Bottles: who is fitter, by the rounded fitness of the two days. */
export function bottleWords(now: DayLoad | null, then: DayLoad | null, than: string): Words {
	const line = `Today or ${than}`;
	/** A whole number with a real minus sign, or dashes when it is unknown. */
	const round = (value: number | null) =>
		value === null ? NONE : String(Math.round(value)).replace('-', '−');
	if (now?.fitness == null || then?.fitness == null) return { line, big: NONE, more: [] };
	const by = Math.round(now.fitness) - Math.round(then.fitness);
	const big = !by ? 'As fit' : by > 0 ? 'Fitter now' : 'Fitter then';
	return {
		line,
		big,
		more: [
			`Fitness ${round(now.fitness)}, was ${round(then.fitness)}`,
			`Form ${round(now.form)}, was ${round(then.form)}`
		]
	};
}
