// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the weeks of a season into the outline of a hill: more training is higher.
 */

import type { PlanPreviewWeek } from '../../application/dto';
import { phaseTitle } from '../season-chart';
import { n } from '$lib/ui/poster/shapes';

/** Points along the season's outline; enough for smooth slopes on the widest screen. */
export const POINTS = 160;

/** Average each point with its neighbours, `reach` to both sides. */
const soften = (points: readonly number[], reach: number): number[] =>
	points.map((_, i) => {
		const part = points.slice(Math.max(0, i - reach), i + reach + 1);
		return part.reduce((sum, value) => sum + value, 0) / part.length;
	});

/**
 * The season's outline as `POINTS` heights in 0..1: each week's minutes as a share of `top`,
 * joined by slopes that never overshoot a week (monotone cubic interpolation).
 */
export function outline(minutes: readonly number[], top: number, reach = 3): number[] {
	if (!minutes.length || !(top > 0)) return Array<number>(POINTS).fill(0);
	const weeks = minutes.map((value) => Math.min(1, Math.max(0, value / top)));
	const heights = [weeks[0]! * 0.8, ...weeks, weeks.at(-1)! * 0.85];
	const steps = heights.slice(1).map((value, i) => value - heights[i]!);
	const lean = heights.map((_, i) => {
		const before = steps[i - 1] ?? 0;
		const after = steps[i] ?? 0;
		return before * after > 0 ? (2 * before * after) / (before + after) : 0;
	});
	const line = Array.from({ length: POINTS }, (_, i) => {
		const x = (i / (POINTS - 1)) * (heights.length - 1);
		const a = Math.min(heights.length - 2, Math.floor(x));
		const t = x - a;
		return (
			heights[a]! * (1 + 2 * t) * (1 - t) ** 2 +
			lean[a]! * t * (1 - t) ** 2 +
			heights[a + 1]! * t * t * (3 - 2 * t) +
			lean[a + 1]! * t * t * (t - 1)
		);
	});
	return soften(line, reach);
}

/** A rising outline shown before there is a plan. It carries no data and is drawn dotted. */
export const sketch = (): number[] =>
	outline([0.34, 0.46, 0.4, 0.58, 0.68, 0.6, 0.84, 1, 0.94, 0.6], 1);

/** Ease from one outline to another; `t` runs from 0 to 1. */
export function between(from: readonly number[], to: readonly number[], t: number): number[] {
	const left = (1 - Math.min(1, Math.max(0, t))) ** 3;
	return to.map((value, i) => value + ((from[i] ?? 0) - value) * left);
}

/** The hill, ready to draw. */
export type Ridge = Readonly<{
	/** How far from the left a point is, in pixels. */
	x: (index: number) => number;
	/** Height of the road at each point, from the top. */
	ys: readonly number[];
	/** Where full height is, from the top. */
	high: number;
	/** Where no height is, from the top. */
	low: number;
	/** Point index of the highest place. */
	peak: number;
	/** The road, and the ground's three layers from front face to foot. */
	road: string;
	/** The three layers of ground. */
	layers: readonly [string, string, string];
}>;

/** Room for the phase names under the season, and for the hours label above it. */
const FOOT = 44;
/** Room for the hours above the hill, in pixels. */
const LABEL = 58;

/**
 * Place an outline in a scene of `w` by `h` whose title ends at `title`. Hills, not towers: in a
 * tall scene the season stays low, so the poster shows above it.
 */
export function ridge(
	outlineHeights: readonly number[],
	w: number,
	h: number,
	title: number,
	overlap: number,
	pad: number
): Ridge {
	const low = h - overlap;
	const zero = low - FOOT;
	const room = Math.max(40, Math.min(zero - title - LABEL, 130 + w * 0.2));
	/** The place from left to right of a point. */
	const x = (index: number) => pad + (index / (POINTS - 1)) * (w - pad * 2);
	const ys = outlineHeights.map((value) => zero - value * room);
	const middle = soften(ys, 7).map((y, i) => Math.max(ys[i]! + 14, y + (low - y) * 0.36));
	const deep = soften(ys, 16).map((y, i) =>
		Math.max(middle[i]! + 8, Math.min(low - 34, y + (low - y) * 0.7))
	);
	/** Writes points down as a line. */
	const line = (points: readonly number[]) => points.map((y, i) => `L${n(x(i))} ${n(y)}`).join('');
	/** Writes points down as a hill, filled to the bottom. */
	const band = (points: readonly number[]) =>
		`M-9 ${n(h + 9)}V${n(points[0]!)}${line(points)}L${n(w + 9)} ${n(points.at(-1)!)}V${n(h + 9)}z`;
	return {
		x,
		ys,
		high: zero - room,
		low,
		peak: outlineHeights.indexOf(Math.max(...outlineHeights)),
		road: `M0 ${n(ys[0]!)}${line(ys)}`,
		layers: [band(ys), band(middle), band(deep)]
	};
}

/** One stretch of the season under one name. */
export type PhaseSpan = Readonly<{ name: string; from: number; weeks: number }>;

/**
 * The season's stretches in order. A recovery week belongs to the stretch around it: naming
 * every fourth week would leave no room to name the phases.
 */
export function phaseSpans(weeks: readonly Pick<PlanPreviewWeek, 'phase'>[]): PhaseSpan[] {
	const spans: { name: string; from: number; weeks: number }[] = [];
	weeks.forEach(({ phase }, index) => {
		const last = spans.at(-1);
		const name = phaseTitle(phase);
		if (last && (phase === 'recovery' || last.name === name)) last.weeks += 1;
		else spans.push({ name, from: index, weeks: 1 });
	});
	return spans;
}
