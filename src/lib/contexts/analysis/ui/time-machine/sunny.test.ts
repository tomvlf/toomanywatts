// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { dune, flow, roadWide } from './sunny';

const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

it('flows through the given points without leaving their boxes', () => {
	const points = [
		[100, 50],
		[200, 150],
		[300, 140]
	] as const;
	const line = flow(points);
	expect(line[0]).toEqual([100, 50]);
	expect(line.at(-1)).toEqual([300, 140]);
	for (const [x, y] of line) {
		expect(x).toBeGreaterThanOrEqual(100);
		expect(x).toBeLessThanOrEqual(300);
		expect(y).toBeGreaterThanOrEqual(50);
		expect(y).toBeLessThanOrEqual(150);
	}
});

it('keeps a dune inside the picture, its crest around the given height', () => {
	const d = dune(390, 600, 300, 40, 2.2);
	const values = numbers(d);
	// The numbers alternate x, y: the first and last y are the bottom corners.
	const heights = values.filter((_, index) => index % 2 === 1).slice(1);
	expect(heights.length).toBe(41);
	for (const height of heights) {
		expect(height).toBeLessThanOrEqual(300);
		expect(height).toBeGreaterThanOrEqual(300 - 40);
	}
});

it('widens the road towards you', () => {
	expect(roadWide(500, 100, 600, 1)).toBeGreaterThan(roadWide(100, 100, 600, 1));
});
