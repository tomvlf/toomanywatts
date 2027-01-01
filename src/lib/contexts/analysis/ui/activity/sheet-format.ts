// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes numbers the way the page of an activity shows them.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { formatClock } from '$lib/shared-kernel/units';
import { messages } from '../messages';

/** The measured channels the map-and-sheet page names, colours and reads out. */
export type SheetChannel = 'power' | 'hr' | 'speed' | 'cadence' | 'elevation';

/** A value and its unit apart, so the unit can be set lighter. Missing is `--` without a unit. */
export type Shown = readonly [value: string, unit: string];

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

/** Minutes and seconds per kilometre from km/h: "4:32". Standing still has no pace. */
export function paceOf(kmh: number | null | undefined): string {
	if (!known(kmh) || kmh <= 0) return '--';
	const seconds = Math.round(3600 / kmh);
	// Slower than an hour per kilometre is standing about, not a pace.
	return seconds < 3600 ? formatClock(seconds) : '--';
}

/** A value with a unit, or `--` alone. */
const withUnit = (text: string, unit: string): Shown => (text === '--' ? none : [text, unit]);

/** One channel's value as the page shows it; sports read by pace show speed as pace. */
export function show(
	channel: SheetChannel,
	value: number | null | undefined,
	pace: boolean
): Shown {
	switch (channel) {
		case 'power':
			return withUnit(whole(value), 'W');
		case 'hr':
			return withUnit(whole(value), 'bpm');
		case 'speed':
			return pace ? withUnit(paceOf(value), '/km') : withUnit(tenths(value), 'km/h');
		case 'cadence':
			return withUnit(whole(value), 'rpm');
		case 'elevation':
			return withUnit(whole(value), 'm');
	}
}

/** Value and unit as one text: "245 W". */
export const text = ([value, unit]: Shown) => (unit ? `${value} ${unit}` : value);

/** A channel's name as the page says it. */
export const channelName = (channel: SheetChannel, pace: boolean) => {
	const m = messages();
	return {
		power: m.stat_power,
		hr: m.stat_heart_rate,
		speed: pace ? m.stat_pace : m.stat_speed,
		cadence: m.stat_cadence,
		elevation: m.stat_elevation
	}[channel];
};
