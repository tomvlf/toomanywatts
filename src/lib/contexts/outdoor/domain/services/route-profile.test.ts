// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Route, RoutePoint } from '../model';
import { hasHeights, routeLength, routeProfile } from './route-profile';

/** Metres per degree of latitude on the haversine sphere used by `haversineMetres`. */
const M_PER_DEG = (12_742_000 / 2) * (Math.PI / 180);
const at = (metres: number, alt: number | null): RoutePoint => ({
	lat: metres / M_PER_DEG,
	lng: 0,
	alt,
	time: null
});
const route = (...segments: RoutePoint[][]): Route => ({
	id: 'r1',
	name: 'Test',
	sport: 'ride',
	segments
});

it('resamples a steady 5% climb onto a 10 m grid with a 5% grade', () => {
	const points = Array.from({ length: 11 }, (_, i) => at(i * 100, i * 5));
	const result = routeProfile(route(points));
	if (!result.ok) throw new Error(result.error);
	expect(result.value.lengthM).toBeCloseTo(1000, 0);
	expect(result.value.points).toHaveLength(101);
	expect(result.value.points[50]).toEqual({ d: 500, alt: 25, grade: 5 });
	expect(result.value.points.every((p) => p.grade === 5)).toBe(true);
});

it('refuses a route without two measured altitudes instead of assuming flat ground', () => {
	const result = routeProfile(route([at(0, null), at(500, 12), at(1000, null)]));
	expect(result).toEqual({ ok: false, error: 'This route has no elevation to ride.' });
});

it('counts the distance of unmeasured points and the gap between segments', () => {
	const result = routeProfile(route([at(0, 0), at(200, null)], [at(400, 20), at(600, 20)]));
	if (!result.ok) throw new Error(result.error);
	expect(result.value.lengthM).toBeCloseTo(600, 0);
	// Altitude rises linearly between the two measured points 0 m and 400 m apart.
	expect(result.value.points.find((p) => p.d === 200)?.alt).toBeCloseTo(10, 0);
	expect(result.value.points.find((p) => p.d === 500)?.grade).toBe(0);
});

it('smooths a single altitude step so the trainer is not jerked', () => {
	const result = routeProfile(route([at(0, 0), at(495, 0), at(505, 5), at(1000, 5)]));
	if (!result.ok) throw new Error(result.error);
	const peak = Math.max(...result.value.points.map((p) => p.grade));
	expect(peak).toBeLessThan(15);
	expect(peak).toBeGreaterThan(5);
});

it('ends on the exact route length when it is not a whole step', () => {
	const result = routeProfile(route([at(0, 0), at(1005, 0)]));
	if (!result.ok) throw new Error(result.error);
	expect(result.value.points.at(-1)?.d).toBeCloseTo(1005, 0);
	expect(result.value.points.at(-2)?.d).toBe(1000);
});

it('offers a route for the trainer only when it has two heights, and knows its length either way', () => {
	const flat = route([at(0, null), at(500, 12)]);
	expect(hasHeights(flat)).toBe(false);
	expect(routeLength(flat)).toBeCloseTo(500, 0);
	expect(hasHeights(route([at(0, 3)], [at(500, 12)]))).toBe(true);
});
