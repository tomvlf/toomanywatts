// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import {
	CENTURY_TEMPLATE,
	getGoalTemplate,
	GRAN_FONDO_TEMPLATE,
	HOLIDAY_RIDES_TEMPLATE,
	MOUNTAIN_STAGE_5_TEMPLATE
} from './goal-templates';
import {
	goalTemplateFor,
	ownPace,
	ROUTE_GOAL_ID,
	ROUTE_GOAL_LADDER,
	routeMinutes,
	routeRequirement
} from './route-goal';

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

describe('ownPace', () => {
	it('takes the middle of the ten newest rides, so one odd day changes little', () => {
		expect(ownPace([1.2, 9, 1.1])).toBe(1.2);
		expect(ownPace([1, 1.2, 1.4, 1.6])).toBeCloseTo(1.3, 10);
		expect(ownPace([...Array<number>(10).fill(1.1), ...Array<number>(30).fill(3)])).toBe(1.1);
	});

	it('corrects nothing with fewer than three rides that can be used', () => {
		expect(ownPace([])).toBe(1);
		expect(ownPace([1.5, 1.5])).toBe(1);
		expect(ownPace([1.5, 1.5, 0, Number.NaN, Infinity, -1])).toBe(1);
	});
});

describe('goalTemplateFor', () => {
	const goalRoute = {
		routeId: 'lake',
		name: 'Round the lake',
		lengthM: 120_000,
		climbedM: 1500,
		estimatedMinutes: 385,
		required: routeRequirement(385)
	};

	it("trains for the numbers of the athlete's own road", () => {
		const template = goalTemplateFor({ goalTemplateId: ROUTE_GOAL_ID, goalRoute });
		expect(template).toMatchObject({
			ok: true,
			value: { id: ROUTE_GOAL_ID, sport: 'ride', stages: 1, required: routeRequirement(385) }
		});
	});

	it('trains for the chosen template without a road, and knows no template for a road', () => {
		expect(goalTemplateFor({ goalTemplateId: 'century' })).toEqual(getGoalTemplate('century'));
		// The AI advisor chooses from the templates alone, so this must stay unknown to them.
		expect(goalTemplateFor({ goalTemplateId: ROUTE_GOAL_ID })).toMatchObject({ ok: false });
	});

	it('refuses a road whose training is unknown instead of planning towards nothing', () => {
		const required = { ...goalRoute.required, weeklyMinutes: Number.NaN };
		expect(goalTemplateFor({ goalRoute: { ...goalRoute, required } })).toMatchObject({ ok: false });
	});
});
