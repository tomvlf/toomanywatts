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

/** The road as a filled band around its center, `more` wider on both sides. */
export function roadBand(
	center: readonly Point[],
	wide: (y: number) => number,
	more: number
): string {
	const left = center.map(([x, y]) => `${n(x - wide(y) / 2 - more)} ${n(y)}`).join('L');
	const right = [...center]
		.reverse()
		.map(([x, y]) => `${n(x + wide(y) / 2 + more)} ${n(y)}`)
		.join('L');
	return `M${left}L${right}z`;
}

/**
 * The shade's outline: from the top middle over to the right edge, down to the bottom, back to
 * the road's last point, and up along the road's center. Used to clip the shaded side.
 */
export function shadeOutline(
	w: number,
	h: number,
	center: readonly Point[],
	from: number,
	u: number
): string {
	const top = from - 24 * u;
	const last = center.at(-1)!;
	const back = [...center]
		.reverse()
		.map(([x, y]) => `${n(x)} ${n(y)}`)
		.join('L');
	return `M${n(w * 0.5)} ${n(top)}C${n(w * 0.68)} ${n(top - 26 * u)} ${n(w * 0.82)} ${n(top - 4 * u)} ${n(w)} ${n(top - 20 * u)}V${n(h)}H${n(last[0])}L${back}z`;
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

/**
 * The whole sunny side for one set of row pulls. `low` is the height under the words and `u` the
 * wide-screen unit (1.7 on a wide screen, 1 on a phone).
 */
export function sunScene(
	w: number,
	h: number,
	low: number,
	pulls: readonly number[],
	u: number
): SunScene {
	const from = low + 56 * u;
	const row = (h - from) / pulls.length;
	const center = roadCenter(w, from, h, pulls, u);
	/** How wide the road is at a height; it gets narrower further away. */
	const wide = (y: number) => roadWide(y, from, h, u);
	return {
		sun: { cx: w * 0.8, cy: low - 6 * u, r: 38 * u },
		lit: [
			{ d: dune(w, h, from - 14 * u, 34 * u, 2.2), tone: 'far' },
			{ d: dune(w, h, from - 18 * u, 14 * u, 4.4), tone: 'near' },
			{ d: dune(w, h, from + row * 2.6, row * 0.9, 0.4), tone: 'dune' },
			{ d: dune(w, h, from + row * 3.3, row * 0.9, 1), tone: 'near' },
			{ d: dune(w, h, from + row * 5.6, row * 0.9, 3), tone: 'dune' },
			{ d: dune(w, h, from + row * 6.2, row * 0.8, 3.4), tone: 'near' }
		],
		shaded: [
			{ d: dune(w, h, from + row * 1.9, row, 5), tone: 'fold' },
			{ d: dune(w, h, from + row * 2.6, row, 5.5), tone: 'shade' },
			{ d: dune(w, h, from + row * 5, row, 2), tone: 'fold' },
			{ d: dune(w, h, from + row * 5.7, row, 2.6), tone: 'shade' }
		],
		shade: shadeOutline(w, h, center, from, u),
		edge: roadBand(center, wide, 1.6 * u),
		road: roadBand(center, wide, 0)
	};
}
