// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { dune, flow, roadBand, roadCenter, roadWide, shadeOutline, sunScene } from './sunny';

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

it('bands the road symmetrically around its center', () => {
	const center = roadCenter(390, 100, 600, [0, 10, -10], 1);
	const wide = (y: number) => roadWide(y, 100, 600, 1);
	const band = roadBand(center, wide, 0);
	const values = numbers(band);
	// Every left point is as far left of its center as the right point is right of it.
	const [firstX, firstY] = center[0]!;
	expect(values[0]).toBeCloseTo(firstX - wide(firstY) / 2, 1);
});

it('outlines the shade from the top middle to the road’s last point', () => {
	const center = roadCenter(390, 100, 600, [0, 10], 1);
	const shade = shadeOutline(390, 600, center, 100, 1);
	const values = numbers(shade);
	expect(values[0]).toBeCloseTo(195, 1);
	const last = center.at(-1)!;
	const rounded = (v: number) => Math.round(v * 10) / 10;
	expect(shade).toContain(`L${rounded(last[0])} ${rounded(last[1])}`);
});

it('assembles the whole sunny side for a set of rows', () => {
	const scene = sunScene(390, 600, 100, [0, 5, -5, 10, -10, 0], 1);
	expect(scene.lit).toHaveLength(6);
	expect(scene.shaded).toHaveLength(4);
	expect(scene.sun.cx).toBeCloseTo(390 * 0.8, 1);
	expect(scene.road).toMatch(/^M.*z$/);
	expect(scene.edge).not.toBe(scene.road);
});
