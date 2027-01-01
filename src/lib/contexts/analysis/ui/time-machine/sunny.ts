// SPDX-License-Identifier: Apache-2.0
// The sunny side of the Time machine as pure drawing: dunes, the road between the sunlit side
// (today, left) and the shaded side (the other day, right), and the shade's outline. Ported from
// docs/prototypes/time-machine/1-sunny-side.html and tm.js. Colors stay in the component: every
// part names its tone instead.

import { n } from '$lib/ui/poster/shapes';

/** A place: from the left and from the top. */
export type Point = readonly [number, number];

/** The flat tones of the picture, from light and far to dark and near. */
export type Tone = 'far' | 'near' | 'dune' | 'fold' | 'shade';
/** One dune: its shape and its color. */
export type Dune = Readonly<{ d: string; tone: Tone }>;

/** A smooth line through points: many small steps, easing into each point. */
export function flow(points: readonly Point[]): Point[] {
	const out: Point[] = [];
	for (let i = 0; i < points.length - 1; i++) {
		const [x, y] = points[i]!;
		const [x2, y2] = points[i + 1]!;
		for (let step = 0; step < 16; step++) {
			const t = step / 16;
			out.push([x + (x2 - x) * t * t * (3 - 2 * t), y + (y2 - y) * t]);
		}
	}
	out.push(points.at(-1)!);
	return out;
}

/** One dune across the whole width: its crest around `y`, `lift` high, `off` phases the waves. */
export function dune(w: number, h: number, y: number, lift: number, off: number): string {
	const crest = Array.from({ length: 41 }, (_, i) => {
		const top = y - lift * (0.5 + 0.5 * Math.sin(i / 6.5 + off));
		return `L${n((w * i) / 40)} ${n(top)}`;
	}).join('');
	return `M0 ${n(h)}${crest}V${n(h)}z`;
}

/**
 * The road's center line: centered above the rows, each row pushes it by its `by` percent of the
 * width (already clamped), and it leaves the bottom at the last row's pull.
 */
export function roadCenter(
	w: number,
	from: number,
	h: number,
	pulls: readonly number[],
	u: number
): Point[] {
	/** The place from left to right, from a percentage off the middle. */
	const x = (by: number) => w * (0.5 + by / 100);
	const row = (h - from) / pulls.length;
	return flow([
		[w * 0.5, from - 24 * u],
		...pulls.map((by, i) => [x(by), from + row * (i + 0.5)] as Point),
		[x(pulls.at(-1) ?? 0), h + 4] as Point
	]);
}

/** The road's width at height `y`: narrow at the top, wider towards you. `u` is the wide unit. */
export function roadWide(y: number, from: number, h: number, u: number): number {
	return (3 + (11 * (y - from + 24 * u)) / (h - from + 24 * u)) * u;
}

/** All parts of the picture. */
export type SunScene = Readonly<{
	/** The sun's circle, above the rows. */
	sun: Readonly<{ cx: number; cy: number; r: number }>;
	/** Dunes on the sunny side, far to near. */
	lit: readonly Dune[];
	/** Dunes inside the shaded side, far to near. */
	shaded: readonly Dune[];
	/** The shade's outline, for clipping the shaded side. */
	shade: string;
	/** The road's edge and its surface. */
	edge: string;
	/** The road itself. */
	road: string;
}>;
