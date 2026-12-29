// SPDX-License-Identifier: Apache-2.0
// The Power (or Pace) tab as pure drawing: two lines, time across and output up, both logarithmic.
// The athlete slides along time; the gap between the lines at that time is the number on the page.
// Colors stay in the component.

import { n } from '$lib/ui/poster/shapes';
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
	/** The height of the time axis, in pixels from the top. */
	foot: number;
	/** Time to horizontal position. */
	x(seconds: number): number;
	/** Horizontal position to time: the inverse of `x`. */
	secondsAt(position: number): number;
	/** Output to vertical position. */
	y(output: number): number;
}>;

/** The space a value label needs above or below the lines, in pixels on a phone. */
const LABEL_ROOM = 48;

/**
 * The scales that fit every given curve in a picture of `w` by `h`, under words of `low` pixels.
 * `u` is how much larger everything is on a wide screen. Null without a curve.
 */
export function powerScale(
	curves: readonly (HoldCurve | null)[],
	unit: Unit,
	w: number,
	h: number,
	low: number,
	u: number
): PowerScale | null {
	const from = SHORTEST_EFFORT_SECONDS[unit];
	const to = LONGEST_HOLD_SECONDS;
	const outputs = curves.flatMap((curve) =>
		curve
			? [Math.max(from, curve[0]!.seconds), to, curve.at(-1)!.seconds]
					.map((seconds) => outputFor(curve, seconds))
					.filter((output) => output !== null)
			: []
	);
	if (!outputs.length) return null;
	const foot = h - 38 * u;
	const side = 24 * u;
	const [top, bottom] = [low + LABEL_ROOM * u, foot - LABEL_ROOM * u];
	const [most, least] = [Math.log(Math.max(...outputs)), Math.log(Math.min(...outputs))];
	const times = Math.log(to / from);
	return {
		from,
		to,
		foot,
		x: (seconds) => side + ((w - 2 * side) * Math.log(seconds / from)) / times,
		secondsAt: (position) => from * Math.exp(((position - side) / (w - 2 * side)) * times),
		// One single output has no height of its own: it lies in the middle.
		y: (output) =>
			most > least
				? bottom - ((Math.log(output) - least) / (most - least)) * (bottom - top)
				: (top + bottom) / 2
	};
}

/** Points along the time axis. */
const SAMPLES = 120;
/** The times at which a line is drawn, evenly spread over the picture. */
const times = ({ from, to }: PowerScale) =>
	Array.from({ length: SAMPLES + 1 }, (_, i) => from * (to / from) ** (i / SAMPLES));

/** The points of one line, only where the curve knows an output. */
export function linePoints(curve: HoldCurve, scale: PowerScale): [number, number][] {
	return times(scale).flatMap((seconds) => {
		const output = outputFor(curve, seconds);
		return output === null ? [] : [[scale.x(seconds), scale.y(output)] as [number, number]];
	});
}

/** One line, drawn only where the curve knows an output; empty when it knows none. */
export function linePath(curve: HoldCurve, scale: PowerScale): string {
	const points = linePoints(curve, scale).map(([x, y]) => `${n(x)} ${n(y)}`);
	return points.length ? `M${points.join('L')}` : '';
}

/** The space between the two lines, where both are known. */
export function gapPath(a: HoldCurve, b: HoldCurve, scale: PowerScale): string {
	const both = times(scale).flatMap((seconds) => {
		const [one, other] = [outputFor(a, seconds), outputFor(b, seconds)];
		if (one === null || other === null) return [];
		const x = n(scale.x(seconds));
		return [{ one: `${x} ${n(scale.y(one))}`, other: `${x} ${n(scale.y(other))}` }];
	});
	if (!both.length) return '';
	const back = both.map(({ other }) => other).reverse();
	return `M${[...both.map(({ one }) => one), ...back].join('L')}z`;
}

/** Where a value label stands. */
export type Label = Readonly<{ left: number; top: number }>;
/**
 * The place of a value label: over the lines to the right of `x`, or under them to the left,
 * because the lines go down to the right. It stays inside the picture and never lies on a line.
 */
export function labelAt(
	where: 'over' | 'under',
	x: number,
	size: Readonly<{ width: number; height: number }>,
	picture: Readonly<{ width: number; dot: number }>,
	curves: readonly (HoldCurve | null)[],
	scale: PowerScale
): Label {
	const { width, height } = size;
	const { dot } = picture;
	const wanted = where === 'over' ? x - 2 * dot : x + 2 * dot - width;
	const left = Math.max(8, Math.min(picture.width - 8 - width, wanted));
	const heights = Array.from({ length: 13 }, (_, i) => left + (width * i) / 12)
		.concat(x)
		.flatMap((at) => {
			const seconds = Math.min(scale.to, Math.max(scale.from, scale.secondsAt(at)));
			return curves.flatMap((curve) => {
				const output = curve && outputFor(curve, seconds);
				return output === null ? [] : [scale.y(output)];
			});
		});
	const top =
		where === 'over' ? Math.min(...heights) - dot - 6 - height : Math.max(...heights) + dot + 6;
	return { left, top };
}
