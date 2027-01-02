// SPDX-License-Identifier: Apache-2.0
// The three lines of words for each tab of the Time machine, in place of the old score. Ported
// from docs/prototypes/time-machine/tm.js and the plan's section 6.2: the words say who wins, on
// every tab, and a missing value shows `--`, never a zero.

import { formatClock, formatSpan } from '$lib/shared-kernel/units';
import type { Output, Place, SportPast } from '../../application/queries/time-machine';
import { outputText, paceUnit, placeText, type Row } from './words';
import { messages } from '../messages';

/** The words on the picture: a line, the big answer, and the lines under it. */
export type Words = Readonly<{ line: string; big: string; more: readonly string[] }>;
/** What is shown for a missing value. */
const NONE = '--';

/** Today's load for the bottles: taller is fitter, fuller is fresher. */
export type DayLoad = Readonly<{ fitness: number | null; form: number | null }>;

/** Numbers: who is stronger, and how many of the comparable numbers are better. */
export function numbersWords(rows: readonly Row[], than: string): Words {
	const m = messages();
	const line = m.today_or(than);
	const comparable = rows.filter((row) => row.both);
	if (!comparable.length) return { line, big: NONE, more: [] };
	const won = comparable.filter((row) => row.won === 'now').length;
	const lost = comparable.filter((row) => row.won === 'then').length;
	if (won === lost) return { line, big: m.as_strong, more: [] };
	const big = won > lost ? m.stronger_now : m.stronger_then;
	return { line, big, more: [m.numbers_better(Math.max(won, lost), comparable.length)] };
}

/** Climbs and races: the place, and the gap in whole seconds. */
export function climbWords(
	place: Place,
	now: number | null,
	then: number | null,
	todaysWeight: boolean
): Words {
	const m = messages();
	const more = [`${placeText(place)}${todaysWeight ? m.with_todays_weight : ''}`];
	if (now === null || then === null) return { line: place.name, big: NONE, more };
	const gap = Math.round(then) - Math.round(now);
	const big = !gap ? m.as_fast : `${formatClock(Math.abs(gap))} ${gap > 0 ? m.faster : m.slower}`;
	return { line: place.name, big, more };
}

/**
 * Power or pace: what the athlete holds for a duration, and how much more or less that is than on
 * the other day. The gap is taken between the shown whole watts or seconds per pace distance, so the
 * three numbers always add up. It is an estimate unless both days have a best effort of exactly
 * this duration.
 */
export function powerWords(
	seconds: number,
	now: Output | null,
	then: Output | null,
	unit: SportPast['unit'],
	paceMetres = 1000
): Words {
	const m = messages();
	const watts = unit === 'watts';
	const line = watts ? m.power_for(formatSpan(seconds)) : m.pace_for(formatSpan(seconds));
	if (!now && !then) return { line, big: NONE, more: [] };
	const values = `${outputText(now?.output ?? null, unit, paceMetres)}${m.was(outputText(then?.output ?? null, unit, paceMetres))}`;
	const measured = (!now || now.measured) && (!then || then.measured);
	const more = [measured ? values : `${values}${m.estimate_suffix}`];
	if (!now || !then) return { line, big: NONE, more };
	if (watts) {
		const gap = Math.round(now.output) - Math.round(then.output);
		return { line, big: gap ? `${gap > 0 ? '+' : '−'}${Math.abs(gap)} W` : m.as_strong, more };
	}
	// A pace is better when it takes less time.
	const gap = Math.round(paceMetres / then.output) - Math.round(paceMetres / now.output);
	const size = Math.abs(gap) < 60 ? `${Math.abs(gap)} s` : formatClock(Math.abs(gap));
	return {
		line,
		// The unit stays together at the end of a line.
		big: gap
			? `${size}/${paceUnit(paceMetres).replace(' ', '\u00a0')} ${gap > 0 ? m.faster : m.slower}`
			: m.as_fast,
		more
	};
}

/** Bottles: who is fitter, by the rounded fitness of the two days. */
export function bottleWords(now: DayLoad | null, then: DayLoad | null, than: string): Words {
	const m = messages();
	const line = m.today_or(than);
	/** A whole number with a real minus sign, or dashes when it is unknown. */
	const round = (value: number | null) =>
		value === null ? NONE : String(Math.round(value)).replace('-', '−');
	if (now?.fitness == null || then?.fitness == null) return { line, big: NONE, more: [] };
	const by = Math.round(now.fitness) - Math.round(then.fitness);
	const big = !by ? m.as_fit : by > 0 ? m.fitter_now : m.fitter_then;
	return {
		line,
		big,
		more: [
			m.fitness_was(round(now.fitness), round(then.fitness)),
			m.form_was(round(now.form), round(then.form))
		]
	};
}
