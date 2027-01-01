// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes numbers the way the page of an activity shows them.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { paceShownOver, type SportDescriptor } from '$lib/shared-kernel/sports';
import { formatClock } from '$lib/shared-kernel/units';
import { messages } from '../messages';

/** The measured channels the map-and-sheet page names, colours and reads out. */
export type SheetChannel = 'power' | 'hr' | 'speed' | 'cadence' | 'elevation';

/** A value and its unit apart, so the unit can be set lighter. Missing is `--` without a unit. */
export type Shown = readonly [value: string, unit: string];

/** The metres a pace is written over, such as 1000, 500 or 100; false for a sport that shows its speed. */
export type PaceOver = number | false;

/** How this sport writes its speed: the metres of its pace, or false. */
export const paceOver = (sport: Pick<SportDescriptor, 'unit' | 'paceMetres'> | null): PaceOver =>
	sport ? (paceShownOver(sport) ?? false) : false;

/** Whether a cadence counts strokes: only a rower's pace is written over 500 metres. */
export const countsStrokes = (pace: PaceOver) => pace === 500;

/** What is shown for a missing value. */
const none: Shown = ['--', ''];
/** Whether a value is a real number. */
const known = (value: number | null | undefined): value is number =>
	value != null && Number.isFinite(value);

/** Whole number with thousands separated: "1,046". */
export const whole = (value: number | null | undefined) =>
	known(value) ? formatNumber(value) : '--';

/** A proper minus sign, and never "-0.0". */
const minus = (text: string) => text.replace(/^-(0([.,]0+)?)$/, '$1').replace('-', '−');

/** One decimal: "28.4", "−3.1". */
export const tenths = (value: number | null | undefined) =>
	known(value) ? minus(formatNumber(value, 1, true)) : '--';

/** Two decimals, for ratios: "0.84". */
export const hundredths = (value: number | null | undefined) =>
	known(value) ? minus(formatNumber(value, 2, true)) : '--';

/** With its sign, for a difference: "+12", "−4". */
export const signed = (value: number) => {
	const rounded = Math.round(value);
	return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}`;
};

/** Minutes and seconds per kilometre, or per `metres`, from km/h: "4:32". Standing still has no pace. */
export function paceOf(kmh: number | null | undefined, metres = 1000): string {
	if (!known(kmh) || kmh <= 0) return '--';
	const seconds = 3600 / kmh;
	// Slower than an hour per kilometre is standing about, not a pace.
	return Math.round(seconds) < 3600 ? formatClock((seconds * metres) / 1000) : '--';
}

/** What a pace is written over: "/km" or "/100 m". */
export const paceUnit = (metres: number) => (metres === 1000 ? '/km' : `/${metres}\u00a0m`);

/** A distance in kilometres, or in metres where the pace is over less than a kilometre, as in a pool. */
export const distanceText = (metres: number | null, pace: PaceOver) =>
	metres === null
		? '--'
		: pace !== false && pace < 1000
			? `${whole(metres)} m`
			: `${tenths(metres / 1000)} km`;

/** A value with a unit, or `--` alone. */
const withUnit = (text: string, unit: string): Shown => (text === '--' ? none : [text, unit]);

/** One channel's value as the page shows it; sports read by pace show speed as pace. */
export function show(
	channel: SheetChannel,
	value: number | null | undefined,
	pace: PaceOver
): Shown {
	switch (channel) {
		case 'power':
			return withUnit(whole(value), 'W');
		case 'hr':
			return withUnit(whole(value), 'bpm');
		case 'speed':
			return pace ? withUnit(paceOf(value, pace), paceUnit(pace)) : withUnit(tenths(value), 'km/h');
		case 'cadence':
			return withUnit(whole(value), countsStrokes(pace) ? 'spm' : 'rpm');
		case 'elevation':
			return withUnit(whole(value), 'm');
	}
}

/** Value and unit as one text: "245 W". */
export const text = ([value, unit]: Shown) => (unit ? `${value} ${unit}` : value);

/** A channel's name as the page says it. */
export const channelName = (channel: SheetChannel, pace: PaceOver) => {
	const m = messages();
	return {
		power: m.stat_power,
		hr: m.stat_heart_rate,
		speed: pace ? m.stat_pace : m.stat_speed,
		cadence: countsStrokes(pace) ? m.stat_stroke_rate : m.stat_cadence,
		elevation: m.stat_elevation
	}[channel];
};
