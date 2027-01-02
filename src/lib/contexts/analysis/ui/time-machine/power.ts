// SPDX-License-Identifier: Apache-2.0
// The Power (or Pace) tab as pure drawing: two lines, time across and output up, both logarithmic.
// The athlete slides along time; the gap between the lines at that time is the number on the page.
// Colors stay in the component.

import {
	LONGEST_HOLD_SECONDS,
	SHORTEST_EFFORT_SECONDS,
	outputFor,
	type HoldCurve,
	type SportPast
} from '../../application/queries/time-machine';

/** Whether the sport is measured by power or by pace. */
export type Unit = SportPast['unit'];

/* ---- the durations to choose from ---- */

/** Round durations, in seconds. Every duration the app measures a best effort for is one of them. */
const STOPS = [
	5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720, 900, 1200, 1500, 1800,
	2400, 3000, 3600, 4500, 5400, 7200, 9000, 10_800, 14_400
] as const;
/** The page opens with the effort riders and runners know best. */
export const OPENING_SECONDS = 1200;

/** The durations of a sport, short to long: from 5 s in watts, from a minute in pace. */
export const stopsFor = (unit: Unit): readonly number[] =>
	STOPS.filter((seconds) => seconds >= SHORTEST_EFFORT_SECONDS[unit]);

/** The number of the stop nearest to a duration, as the eye sees it on the logarithmic scale. */
export function stopNear(stops: readonly number[], seconds: number): number {
	/** How far a stop is from the duration, as a factor. */
	const away = (stop: number) => Math.abs(Math.log(stop / seconds));
	return stops.reduce((best, stop, i) => (away(stop) < away(stops[best]!) ? i : best), 0);
}

/** The stop to open with: 20 minutes, or the nearest one that today's curve has an answer for. */
export function openingStop(stops: readonly number[], curve: HoldCurve | null): number {
	const known = curve ? stops.filter((seconds) => outputFor(curve, seconds) !== null) : [];
	const from = known.length ? known : stops;
	return stops.indexOf(from[stopNear(from, OPENING_SECONDS)]!);
}

/* ---- the picture ---- */

/** The scales of one picture. */
export type PowerScale = Readonly<{
	/** The shortest time drawn, in seconds. */
	from: number;
	/** The longest time drawn, in seconds. */
	to: number;
	/** Time to horizontal position. */
	x(seconds: number): number;
	/** Horizontal position to time: the inverse of `x`. */
	secondsAt(position: number): number;
	/** Output to vertical position. */
	y(output: number): number;
}>;
/** The room for the line, in pixels: beside it, above it and below it. */
type Room = Readonly<{ side: number; top: number; bottom: number }>;

/**
 * The scales that fit today's line in a picture `w` pixels wide. The other day does not count, so the
 * land stays where it is while the athlete slides through the year. Null without an output.
 */
export function powerScale(
	curve: HoldCurve,
	unit: Unit,
	w: number,
	{ side, top, bottom }: Room
): PowerScale | null {
	const from = SHORTEST_EFFORT_SECONDS[unit];
	const to = LONGEST_HOLD_SECONDS;
	const outputs = [Math.max(from, curve[0]?.seconds ?? from), to, curve.at(-1)?.seconds ?? to]
		.map((seconds) => outputFor(curve, seconds))
		.filter((output) => output !== null);
	if (!outputs.length) return null;
	const [most, least] = [Math.log(Math.max(...outputs)), Math.log(Math.min(...outputs))];
	const times = Math.log(to / from);
	return {
		from,
		to,
		x: (seconds) => side + ((w - 2 * side) * Math.log(seconds / from)) / times,
		secondsAt: (position) => from * Math.exp(((position - side) / (w - 2 * side)) * times),
		// One single output has no height of its own: it lies in the middle.
		y: (output) =>
			most > least
				? bottom - ((Math.log(output) - least) / (most - least)) * (bottom - top)
				: (top + bottom) / 2
	};
}

/** How many places beside each other make one height, so that the line is a hill without corners. */
const SOFT = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
/**
 * The heights of a line, one for every `step` pixels from the left edge to past the right one. A time
 * that the curve does not know gets the height of the nearest one that it knows; the hill goes on a
 * little before the first time and stays level after the last.
 */
export function lineHeights(
	curve: HoldCurve,
	scale: PowerScale,
	w: number,
	step: number
): number[] {
	const [first, last] = [scale.x(scale.from), scale.x(scale.to)];
	const known = Array.from({ length: Math.ceil(w / step) + 2 }, (_, i) => {
		const seconds = scale.secondsAt(Math.min(last, Math.max(first, i * step)));
		return outputFor(curve, Math.min(scale.to, Math.max(scale.from, seconds)));
	});
	/** The output at a place, or the nearest one that is known. */
	const near = (at: number): number => {
		for (let away = 0; away < known.length; away++)
			for (const output of [known[at + away], known[at - away]]) if (output != null) return output;
		return 1;
	};
	const heights = known.map((output, i) => scale.y(output ?? near(i)));
	return heights.map((_, i) => {
		const around = SOFT.map((by) => heights[Math.min(heights.length - 1, Math.max(0, i + by))]!);
		const mean = around.reduce((sum, height) => sum + height, 0) / around.length;
		return mean - Math.max(0, first - i * step) * 0.3;
	});
}

/** Where a value label stands. */
export type Label = Readonly<{ left: number; top: number }>;
/** The size of a label, in pixels. */
type LabelSize = Readonly<{ width: number; height: number }>;
/**
 * The places of both value labels. Today's stands above you, or beside you when there is no room under
 * the words; the other one stands under both dots. `you` is where you stand and how high you are,
 * `below` the lowest dot, `low` where the words end and `foot` where the times begin.
 */
export function labelsAt(
	you: Readonly<{ x: number; y: number; high: number }>,
	below: number,
	picture: Readonly<{ width: number; low: number; foot: number }>,
	now: LabelSize,
	then: LabelSize
): Readonly<Record<'now' | 'then', Label>> {
	/** Keeps a label inside the picture. */
	const inside = (left: number, { width }: LabelSize) =>
		Math.max(8, Math.min(picture.width - 8 - width, left));
	const over = you.y - you.high - 4 - now.height;
	const aside = you.high * 0.38;
	const right = you.x + aside;
	return {
		now:
			over >= picture.low
				? { left: inside(you.x - now.width / 2, now), top: over }
				: {
						left:
							right + now.width <= picture.width - 8
								? right
								: inside(you.x - aside - now.width, now),
						top: Math.max(picture.low, you.y - you.high * 0.72)
					},
		then: {
			left: inside(you.x - then.width / 2, then),
			top: Math.min(below + 14, picture.foot - then.height)
		}
	};
}
