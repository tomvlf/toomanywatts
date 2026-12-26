// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Route } from '../model';
import { climbedAlong, climbedBetween, summarizeRoute, SHAPE_STEPS } from './route-shape';

/** A straight road north with a point every ~11.1 m, its height given by the distance in metres. */
const road = (metres: number, height: (d: number) => number | null): Route => ({
	id: 'r',
	name: 'Loop',
	sport: 'ride',
	segments: [
		Array.from({ length: Math.round(metres / 11.12) + 1 }, (_, i) => ({
			lat: 51 + i / 10_000,
			lng: 4,
			alt: height(i * 11.12),
			time: null
		}))
	]
});
/** Points with only a height, 10 m apart. */
const points = (heights: number[]) => heights.map((alt, i) => ({ d: i * 10, alt, grade: 0 }));

describe('climbed metres along a route', () => {
	it('counts rises of 2 m and more, and never the way down', () => {
		expect(climbedAlong(points([100, 105, 110, 90, 95]))).toEqual([0, 5, 10, 10, 15]);
	});

	it('leaves the noise of a flat road out, however long it is', () => {
		const noise = points(Array.from({ length: 12_000 }, (_, i) => 5 + (i % 2)));
		expect(climbedAlong(noise).at(-1)).toBe(0);
	});

	it('counts a slow rise that never makes 2 m in one step', () => {
		const slow = points(Array.from({ length: 101 }, (_, i) => i / 2));
		expect(climbedAlong(slow).at(-1)).toBeCloseTo(50, 5);
	});
});

describe('a route in a list', () => {
	it('keeps the length, the hills and the climbing', () => {
		const { name, lengthM, shape } = summarizeRoute(road(10_000, (d) => d / 20));
		expect(name).toBe('Loop');
		expect(lengthM).toBeGreaterThan(9_950);
		expect(lengthM).toBeLessThan(10_050);
		expect(shape!.heights).toHaveLength(SHAPE_STEPS + 1);
		expect(shape!.climbed.at(-1)).toBeGreaterThan(490);
		expect(shape!.climbed.at(-1)).toBeLessThan(505);
	});

	it('still has a length without heights, but no hills', () => {
		const flat = summarizeRoute(road(3_000, () => null));
		expect(flat.shape).toBeNull();
		expect(flat.lengthM).toBeGreaterThan(2_900);
		expect(climbedBetween(flat, 0, 3_000)).toBeNull();
	});

	it('has no length when the file holds one place', () => {
		expect(summarizeRoute(road(0, () => 10))).toMatchObject({ lengthM: 0, shape: null });
	});
});

describe('the climbing of a part', () => {
	const summary = {
		lengthM: 20_000,
		shape: {
			heights: Array(SHAPE_STEPS + 1).fill(0),
			// 200 m up in the first half, flat after it.
			climbed: Array.from({ length: SHAPE_STEPS + 1 }, (_, i) => Math.min(200, i * 2))
		}
	};

	it('is the difference between its two ends', () => {
		expect(climbedBetween(summary, 0, 20_000)).toBe(200);
		expect(climbedBetween(summary, 5_000, 15_000)).toBe(100);
		expect(climbedBetween(summary, 12_000, 20_000)).toBe(0);
	});

	it('reads between two places of the drawing and stays inside the route', () => {
		expect(climbedBetween(summary, 0, 1_050)).toBe(21);
		expect(climbedBetween(summary, -500, 99_000)).toBe(200);
	});
});
