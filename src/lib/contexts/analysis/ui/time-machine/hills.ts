// SPDX-License-Identifier: Apache-2.0
// How long: the two hills as pure drawing. Across is time and up is output, both logarithmic;
// today's hill is `near`, the other day's `wine`, and the lower one stands in front. Ported from
// docs/prototypes/time-machine/tm.js, on the app's own hold curves. Colors stay in the component.
// The pointer's height and the effort cancel out through these scales, so the dotted line lies
// exactly under the finger.

import { n } from '$lib/ui/poster/shapes';
import {
	LONGEST_HOLD_SECONDS,
	SHORTEST_EFFORT_SECONDS,
	outputFor,
	type EffortScale,
	type HoldCurve,
	type SportPast
} from '../../application/queries/time-machine';

/** Whether the sport is measured by power or by pace. */
export type Unit = SportPast['unit'];

/** The scales of one picture: time across, output up, both logarithmic. */
export type HillScale = Readonly<{
	/** The shortest and longest time drawn. */
	from: number;
	/** The longest time. */
	to: number;
	/** The floor of the hills and the height under the words. */
	foot: number;
	/** The height under the words. */
	low: number;
	/** The picture's width, for the horizontal scale. */
	w: number;
	/** Time to horizontal position, and its inverse. */
	x(seconds: number): number;
	/** The time at a place. */
	secondsAt(position: number): number;
	/** Output to vertical position, and its inverse. */
	y(output: number): number;
	/** The effort at a height. */
	outputAt(height: number): number;
	/** The effort at a share of the slider, and the share of an effort: inverses of each other. */
	effortAt(share: number): number;
	/** The share that belongs to an effort. */
	shareAt(output: number): number;
}>;

/**
 * The scales for one picture and today's curve. Null when the curve knows no output at either
 * end: the hills are then not drawn, and the page asks for a threshold instead.
 */
export function hillScale(
	curve: HoldCurve,
	unit: Unit,
	w: number,
	h: number,
	low: number,
	u: number
): HillScale | null {
	const a = SHORTEST_EFFORT_SECONDS[unit];
	const b = LONGEST_HOLD_SECONDS;
	if (!curve.length) return null;
	// The outputs at the ends of the time scale, within what the curve knows.
	const atStart = outputFor(curve, Math.max(a, curve[0]!.seconds));
	const atEnd = outputFor(curve, Math.min(b, curve.at(-1)!.seconds));
	if (atStart === null || atEnd === null) return null;
	const foot = h - 34 * u;
	const from = low + 30 * u;
	const bottom = Math.log(atEnd * 0.8);
	const top = Math.log(atStart * 1.02);
	const effortLow = Math.log(atEnd * 1.01);
	const effortHigh = Math.log(atStart * 0.99);
	return {
		from: a,
		to: b,
		foot,
		low: from,
		w,
		x: (seconds) => (w * Math.log(seconds / a)) / Math.log(b / a),
		secondsAt: (position) => a * (b / a) ** (position / w),
		y: (output) => foot - ((Math.log(output) - bottom) / (top - bottom)) * (foot - from),
		outputAt: (height) => Math.exp(bottom + ((foot - height) / (foot - from)) * (top - bottom)),
		effortAt: (share) => Math.exp(effortLow + (effortHigh - effortLow) * share),
		shareAt: (output) => (Math.log(output) - effortLow) / (effortHigh - effortLow)
	};
}

/**
 * One hill: the output over log-spaced time, filled to the floor. Only where the curve knows an
 * output is it drawn, and never out to the picture's edge.
 */
export function hillPath(curve: HoldCurve, scale: HillScale): string {
	const points: string[] = [];
	let firstX = 0;
	for (let i = 0; i <= 80; i++) {
		const seconds = scale.from * (scale.to / scale.from) ** (i / 80);
		const output = outputFor(curve, seconds);
		if (output === null) continue;
		if (!points.length) firstX = scale.x(seconds);
		points.push(`${n(scale.x(seconds))} ${n(scale.y(output))}`);
	}
	if (!points.length) return '';
	return `M${n(firstX)} ${n(scale.foot)}L${points.join('L')}V${n(scale.foot)}z`;
}

/**
 * The effort's zone, easiest first, from today's zones. Output is watts or metres per second,
 * so a harder effort is always a greater output against the scale's ascending edges.
 */
export function effortBand(scale: EffortScale, output: number): number {
	const inner = scale.edges.slice(1, -1);
	const band = inner.filter((edge) => output >= edge).length;
	return Math.min(band, scale.zones.length - 1);
}
