// SPDX-License-Identifier: Apache-2.0
// Who is where in a race of the Time machine, and the year as a hill.
import { n } from '$lib/ui/poster/shapes';

/** How fast each of both is, as a share of the faster one; null for who has no time. */
export type Race = Readonly<{ now: number | null; then: number | null }>;
/** Both start together. A missing time leaves that one out; without any the road is empty. */
export function race(now: number | null, then: number | null): Race {
	const first = Math.min(now ?? Infinity, then ?? Infinity);
	/** How far someone with this time is when the fastest arrives. */
	const share = (time: number | null) => (time === null ? null : first / time);
	return { now: share(now), then: share(then) };
}
/** Slow away, slow to a stop. */
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);

/**
 * A year of values as one filled area per run of known days, down to the floor. A day without a
 * value is a gap in the hill, not a zero. With `line` it is only the top of the hill.
 */
export function area(
	values: readonly (number | null)[],
	w: number,
	h: number,
	top: number,
	line = false
): string {
	const step = w / Math.max(1, values.length - 1);
	const parts: string[] = [];
	let run: { x: number; y: number }[] = [];
	/** Ends the current stretch and writes it down as one line. */
	const flush = () => {
		if (!run.length) return;
		const first = run[0]!;
		const last = run.at(-1)!;
		const ridge = run.map((point) => `${n(point.x)} ${n(point.y)}`).join('L');
		const down = line ? '' : `L${n(last.x)} ${n(h)}L${n(first.x)} ${n(h)}z`;
		parts.push(`M${ridge}${down}`);
		run = [];
	};
	values.forEach((value, i) => {
		if (value === null) return flush();
		run.push({ x: i * step, y: h - (value / top) * h });
	});
	flush();
	return parts.join('');
}
