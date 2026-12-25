// SPDX-License-Identifier: Apache-2.0
// The moving parts of the Time machine as pure drawing: the road and who is where on it, and the
// edge of the tug of war. Ported from docs/prototypes/athlete/11-compare.html and places.js.
import { n } from '$lib/ui/poster/shapes';

export type Point = readonly [number, number];
/** The road from start to flag in this many equal steps. */
export const STEPS = 600;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A point of the curve through b and c (Catmull-Rom), `t` of the way from b to c. */
const between = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 *
	(2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

/**
 * STEPS + 1 points along the bends, evenly spaced, so a share of the way is a share of the list.
 * Without `curved` the points are followed exactly, as hairpins need.
 */
export function smooth(bends: readonly Point[], curved: boolean): Point[] {
	const fine: Point[] = [];
	for (let i = 0; curved && i < bends.length - 1; i++) {
		const [a, b, c, d] = [
			bends[Math.max(0, i - 1)]!,
			bends[i]!,
			bends[i + 1]!,
			bends[Math.min(bends.length - 1, i + 2)]!
		];
		for (let k = 0; k < 24; k++)
			fine.push([between(a[0], b[0], c[0], d[0], k / 24), between(a[1], b[1], c[1], d[1], k / 24)]);
	}
	if (curved) fine.push(bends.at(-1)!);
	else fine.push(...bends);
	const far = [0];
	for (let i = 1; i < fine.length; i++)
		far.push(
			far[i - 1]! + Math.hypot(fine[i]![0] - fine[i - 1]![0], fine[i]![1] - fine[i - 1]![1])
		);
	const total = far.at(-1)!;
	let j = 0;
	return Array.from({ length: STEPS + 1 }, (_, i) => {
		const want = (i / STEPS) * total;
		while (j < fine.length - 2 && far[j + 1]! < want) j++;
		const [from, to] = [fine[j]!, fine[j + 1]!];
		const share = (want - far[j]!) / (far[j + 1]! - far[j]! || 1);
		return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
	});
}

/** A road: its points and how wide it is at a height of the picture. */
export type Road = Readonly<{ points: readonly Point[]; wide: (y: number) => number }>;

/** The place on the road after a share of the way. */
export const spotAt = ({ points }: Road, share: number): Point =>
	points[Math.round(clamp(share, 0, 1) * STEPS)]!;

/** The road as a filled band up to a step, `extra` wider on both sides. */
export function strip({ points, wide }: Road, to: number, extra: number): string {
	const [left, right]: [string[], string[]] = [[], []];
	for (let i = 0; i <= to; i++) {
		const [x, y] = points[i]!;
		const [p, q] = [points[Math.max(0, i - 1)]!, points[Math.min(STEPS, i + 1)]!];
		const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
		const half = wide(y) / 2 + extra;
		const [dx, dy] = [((q[1] - p[1]) / long) * half, ((p[0] - q[0]) / long) * half];
		left.push(`${n(x + dx)} ${n(y + dy)}`);
		right.push(`${n(x - dx)} ${n(y - dy)}`);
	}
	return `M${left.join('L')}L${right.reverse().join('L')}z`;
}

/** The way still ahead after a step, as dots in one path. */
export function dots({ points, wide }: Road, from: number): string {
	let path = '';
	let since = 0;
	for (let i = from + 1; i <= STEPS; i++) {
		const [[x, y], [px, py]] = [points[i]!, points[i - 1]!];
		since += Math.hypot(x - px, y - py);
		const r = wide(y) * 0.42;
		if (since < r * 4.2) continue;
		since = 0;
		path += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
	}
	return path;
}

/** Where today and then are, as shares of the road, when the faster one is `t` of the way. */
export type Race = Readonly<{ now: number | null; then: number | null; last: number }>;
/** Both start together. A missing time leaves that rider out; without any the road is empty. */
export function race(now: number | null, then: number | null, t: number): Race {
	const times = [now, then].filter((time) => time !== null);
	const [first, last] = [Math.min(...times), Math.max(...times)];
	const share = (time: number | null) => (time === null ? null : (first / time) * t);
	return { now: share(now), then: share(then), last: times.length ? (first / last) * t : 1 };
}
/** Slow away, slow to a stop. */
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);

/** Top left of the gap's label: beside the last rider, on the side with room. */
export function gapSpot(
	road: Road,
	last: number,
	box: Readonly<{ w: number; h: number }>,
	label: number,
	rider: number
): Point {
	const [x, y] = spotAt(road, last);
	const lead = spotAt(road, 1);
	const right = Math.abs(lead[1] - y) < 40 ? x > lead[0] : x < box.w * 0.5;
	const room = rider + 10;
	return [
		right ? Math.min(x + room, box.w - label - 8) : Math.max(8, x - room - label),
		clamp(y - 15, 4, box.h - 34)
	];
}

/** How far a row pulls the edge, in % of the width: today's value against then's. */
export const pull = (now: number | null, then: number | null) =>
	now === null || then === null || !(then > 0) ? 0 : clamp((now / then - 1) * 100, -25, 25) * 0.8;

/** Today's side of the tug of war: one bend per row, pulled `by` % of the width. */
export function tugOfWar(by: readonly number[], w: number, h: number): string {
	const row = h / by.length;
	const bend = Math.min(18, row * 0.3);
	const x = (index: number) => n(w * (0.5 + by[index]! / 100));
	let d = `M-2 -2H${n(w / 2)}V0C${n(w / 2)} ${n(bend)} ${x(0)} 0 ${x(0)} ${n(bend)}`;
	for (let i = 0; i < by.length - 1; i++) {
		const y = row * (i + 1);
		d += `V${n(y - bend)}C${x(i)} ${n(y)} ${x(i + 1)} ${n(y)} ${x(i + 1)} ${n(y + bend)}`;
	}
	// A little past the edges, so no hairline shows between it and the score above.
	return `${d}V${n(h + 2)}H-2z`;
}

/**
 * A year of values as one filled area per run of known days, down to the floor. A day without a
 * value is a gap in the hill, not a zero.
 */
export function area(values: readonly (number | null)[], w: number, h: number, top: number): string {
	const step = w / Math.max(1, values.length - 1);
	const parts: string[] = [];
	let run: { x: number; y: number }[] = [];
	const flush = () => {
		if (!run.length) return;
		const first = run[0]!;
		const last = run.at(-1)!;
		const line = run.slice(1).map((point) => `${n(point.x)} ${n(point.y)}`).join('L');
		parts.push(
			`M${n(first.x)} ${n(first.y)}${line ? `L${line}` : ''}L${n(last.x)} ${n(h)}L${n(first.x)} ${n(h)}z`
		);
		run = [];
	};
	values.forEach((value, i) => {
		if (value === null) return flush();
		run.push({ x: i * step, y: h - (value / top) * h });
	});
	flush();
	return parts.join('');
}
