// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import {
	CENTURY_TEMPLATE,
	GRAN_FONDO_TEMPLATE,
	HOLIDAY_RIDES_TEMPLATE,
	MOUNTAIN_STAGE_5_TEMPLATE
} from './goal-templates';
import { ROUTE_GOAL_LADDER, routeMinutes, routeRequirement } from './route-goal';

const middle = { ftpWatts: 220, riderKg: 75, bikeKg: 9 };

/** A plain test road: the climbing at 5%, as far down again, and the rest flat. */
function road(km: number, up: number): ProfilePoint[] {
	const slope = up / 0.05;
	const points: ProfilePoint[] = [];
	for (let d = 0; d <= km * 1000; d += 10) {
		const grade = d < slope ? 5 : d < 2 * slope ? -5 : 0;
		points.push({ d, alt: 0, grade });
	}
	return points;
}
/** The time in minutes, or a failed test. */
function takes(points: readonly ProfilePoint[], rider = middle): number {
	const minutes = routeMinutes(points, rider);
	if (!minutes.ok) throw new Error(minutes.error);
	return minutes.value;
}

describe('routeMinutes', () => {
	it('gives the approved goals the minutes they stand at', () => {
		const roads = [road(60, 300), road(100, 500), road(120, 1500)];
		roads.forEach((points, i) =>
			expect(Math.abs(takes(points) - ROUTE_GOAL_LADDER[i]!.minutes)).toBeLessThan(1)
		);
	});

	it('takes a weaker and heavier rider longer', () => {
		const minutes = takes(road(120, 1500), { ftpWatts: 180, riderKg: 80, bikeKg: 9 });
		expect(Math.abs(minutes - 385)).toBeLessThan(1);
	});

	it('never goes downhill faster than 50 km/h', () => {
		const down = [0, 10_000].map((d) => ({ d, alt: 0, grade: -10 }));
		expect(takes(down)).toBeCloseTo(12, 5);
	});

	it('gives no estimate without an FTP, a weight or heights', () => {
		const points = road(60, 300);
		expect(routeMinutes(points, { ...middle, ftpWatts: 0 })).toMatchObject({ ok: false });
		expect(routeMinutes(points, { ...middle, ftpWatts: Number.NaN })).toMatchObject({ ok: false });
		expect(routeMinutes(points, { ...middle, riderKg: 0 })).toMatchObject({ ok: false });
		expect(routeMinutes([], middle)).toMatchObject({ ok: false });
	});
});

describe('routeRequirement', () => {
	it('asks what the approved goals ask at their own times', () => {
		const approved = [
			HOLIDAY_RIDES_TEMPLATE,
			CENTURY_TEMPLATE,
			GRAN_FONDO_TEMPLATE,
			MOUNTAIN_STAGE_5_TEMPLATE
		];
		approved.forEach(({ required }, i) =>
			expect({ ...required, ...routeRequirement(ROUTE_GOAL_LADDER[i]!.minutes) }).toEqual(required)
		);
	});

	it('slides evenly between two goals', () => {
		expect(routeRequirement(385)).toEqual({
			weeklyMinutes: 608,
			longestSessionMinutes: 263,
			intensityMinutes: 122
		});
	});

	it('never asks less than the lightest goal or more than the heaviest', () => {
		expect(routeRequirement(20)).toEqual(routeRequirement(139));
		expect(routeRequirement(683)).toEqual(routeRequirement(480));
	});
});
