// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names, units and colors of the lines in the chart through an activity.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { formatClock } from '$lib/shared-kernel/units';
import type { Timeline, TimelineChannel } from '../../application/queries/activity-streams';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
/** Read a word when it is shown, so a language switch re-mounts with the new words. */
const w = (key: Word): string => messages()[key];

/** How a measurement is shown. */
type ChannelMeta = Readonly<{
	/** The name on screen. */
	label: string;
	/** The unit. */
	unit: string;
	/** How many decimals. */
	digits: number;
	/** The name of its color in the app's style. */
	token: `--${string}`;
	/** Zero is a floor worth showing (power, heart rate); speed and grade scale to their range. */
	fromZero: boolean;
}>;

/** Label, unit, precision and colour token of each timeline channel; labels read when shown. */
export const CHANNELS: Readonly<Record<TimelineChannel, ChannelMeta>> = {
	power: {
		get label() {
			return w('stat_power');
		},
		unit: 'W',
		digits: 0,
		token: '--color-series-1',
		fromZero: true
	},
	target: {
		get label() {
			return w('stat_target');
		},
		unit: 'W',
		digits: 0,
		token: '--color-chart-ink',
		fromZero: true
	},
	hr: {
		get label() {
			return w('stat_heart_rate');
		},
		unit: 'bpm',
		digits: 0,
		token: '--color-series-5',
		fromZero: false
	},
	cadence: {
		get label() {
			return w('stat_cadence');
		},
		unit: 'rpm',
		digits: 0,
		token: '--color-series-2',
		fromZero: true
	},
	speed: {
		get label() {
			return w('stat_speed');
		},
		unit: 'km/h',
		digits: 1,
		token: '--color-series-3',
		fromZero: true
	},
	grade: {
		get label() {
			return w('stat_grade');
		},
		unit: '%',
		digits: 1,
		token: '--color-series-4',
		fromZero: false
	},
	elevation: {
		get label() {
			return w('stat_elevation');
		},
		unit: 'm',
		digits: 0,
		token: '--color-chart-ink',
		fromZero: false
	}
};

/** How a channel is shown; `strokes` when the cadence counts a rower's strokes. */
export const channelOf = (channel: TimelineChannel, strokes = false): ChannelMeta =>
	strokes && channel === 'cadence'
		? { ...CHANNELS.cadence, label: w('stat_stroke_rate'), unit: 'spm' }
		: CHANNELS[channel];

/** One stacked panel per measured channel; the prescription draws over the power panel. */
export type Panel = Readonly<{ channel: TimelineChannel; overlay: TimelineChannel | null }>;

/** The chart panels for an activity: one per measured channel, the targets over power. */
export function panels(line: Timeline): Panel[] {
	/** True when the activity has this measurement. */
	const has = (channel: TimelineChannel) => line.channels.includes(channel);
	const result: Panel[] = [];
	if (has('power') || has('target'))
		result.push({
			channel: has('power') ? 'power' : 'target',
			overlay: has('power') && has('target') ? 'target' : null
		});
	for (const channel of ['hr', 'cadence', 'speed', 'grade', 'elevation'] as const)
		if (has(channel)) result.push({ channel, overlay: null });
	return result;
}

/** The value range a panel spans, padded so a flat line does not sit on the frame. */
export function extent(
	values: readonly (number | null)[],
	fromZero: boolean
): { min: number; max: number } {
	let min = Infinity;
	let max = -Infinity;
	for (const value of values) {
		if (value === null) continue;
		if (value < min) min = value;
		if (value > max) max = value;
	}
	if (min === Infinity) return { min: 0, max: 1 };
	if (fromZero && min > 0) min = 0;
	if (max - min < 1) return { min: min - 1, max: max + 1 };
	return { min, max };
}

/** A channel value with its unit, or `--` when nothing was measured. */
export const formatValue = (channel: TimelineChannel, value: number | null, strokes = false) => {
	const { digits, unit } = channelOf(channel, strokes);
	return value === null ? '--' : `${formatNumber(value, digits, true)} ${unit}`;
};

/** What the crosshair reads at one bucket, every drawn channel included, gaps as `--`. */
export function readout(line: Timeline, index: number, strokes = false): string {
	const m = messages();
	const at = line.x[index];
	if (at === undefined) return '';
	const span =
		line.bucketSeconds > 1
			? `${formatClock(at)}–${formatClock(at + line.bucketSeconds)}`
			: formatClock(at);
	const values = line.channels.map(
		(channel) =>
			`${channelOf(channel, strokes).label} ${formatValue(channel, line.series[channel][index], strokes)}`
	);
	const lap = line.laps.findIndex((lap) => at >= lap.from && at < lap.to);
	return [span, ...(lap >= 0 ? [m.lap_n(lap + 1)] : []), ...values].join(' · ');
}

/** The timeline with one more channel joined in from elsewhere (the GPS elevation). */
export function withChannel(
	line: Timeline,
	channel: TimelineChannel,
	values: readonly (number | null)[]
): Timeline {
	if (!values.some((value) => value !== null)) return line;
	return {
		...line,
		series: { ...line.series, [channel]: values },
		channels: [...line.channels.filter((c) => c !== channel), channel]
	};
}

/** The timeline without the channels the athlete hid in the customize drawer. */
export function withoutChannels(line: Timeline, hidden: ReadonlySet<TimelineChannel>): Timeline {
	return hidden.size ? { ...line, channels: line.channels.filter((c) => !hidden.has(c)) } : line;
}
