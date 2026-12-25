// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	area,
	dots,
	ease,
	gapSpot,
	pull,
	race,
	smooth,
	spotAt,
	STEPS,
	strip,
	tugOfWar,
	type Road
} from './road';

const bends = [
	[0, 400],
	[200, 380],
	[300, 200],
	[100, 100]
] as const;
const road: Road = { points: smooth(bends, true), wide: () => 8 };

describe('the road', () => {
	it.each([true, false])('is evenly spaced and never broken (curved: %s)', (curved) => {
		const points = smooth(bends, curved);
		expect(points).toHaveLength(STEPS + 1);
		expect(points.flat().every(Number.isFinite)).toBe(true);
		expect(points[0]).toEqual([0, 400]);
		expect(points.at(-1)![0]).toBeCloseTo(100);
		const steps = points
			.slice(1)
			.map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]));
		// Across a sharp corner a step cuts it short; on the way it is even.
		expect(Math.max(...steps) / (steps.reduce((a, b) => a + b, 0) / STEPS)).toBeLessThan(1.05);
	});
	it('is solid up to a step and dotted after', () => {
		expect(strip(road, 300, 0).split('L')).toHaveLength(602);
		expect(strip(road, 0, 0)).not.toContain('NaN');
		expect(dots(road, STEPS)).toBe('');
		const count = (from: number) => dots(road, from).split('M').length;
		expect(count(300)).toBeGreaterThan(count(500));
		expect(dots(road, 0)).not.toContain('NaN');
	});
	it('stops at both ends', () => {
		expect(spotAt(road, -1)).toEqual(road.points[0]);
		expect(spotAt(road, 2)).toEqual(road.points[STEPS]);
	});
});

describe('the race', () => {
	it('puts the faster one at the flag and the other where they are then', () => {
		expect(race(100, 125, 1)).toEqual({ now: 1, then: 0.8, last: 0.8 });
		expect(race(200, 100, 1)).toEqual({ now: 0.5, then: 1, last: 0.5 });
		expect(race(100, 125, 0)).toEqual({ now: 0, then: 0, last: 0 });
	});
	it('ends level at equal times', () => {
		expect(race(100, 100, 1)).toEqual({ now: 1, then: 1, last: 1 });
	});
	it('leaves out who has no time', () => {
		expect(race(100, null, 1)).toEqual({ now: 1, then: null, last: 1 });
		expect(race(null, 100, 0.5)).toEqual({ now: null, then: 0.5, last: 0.5 });
		expect(race(null, null, 0)).toEqual({ now: null, then: null, last: 1 });
	});
	it('starts and stops gently', () => {
		expect([0, 0.25, 0.5, 0.75, 1].map(ease)).toEqual([0, 0.125, 0.5, 0.875, 1]);
	});
});

describe('the gap', () => {
	const box = { w: 360, h: 420 };
	it('stands on the side with room, inside the picture', () => {
		const [left] = gapSpot(road, 0, box, 70, 17);
		expect(left).toBe(27);
		const [x] = spotAt(road, 0.6);
		expect(x).toBeGreaterThan(180);
		expect(gapSpot(road, 0.6, box, 70, 17)[0]).toBeCloseTo(x - 97);
		for (let share = 0; share <= 1; share += 0.05) {
			const [gx, gy] = gapSpot(road, share, box, 70, 17);
			expect(gx).toBeGreaterThanOrEqual(8);
			expect(gx + 70).toBeLessThanOrEqual(352);
			expect(gy).toBeGreaterThanOrEqual(4);
			expect(gy).toBeLessThanOrEqual(386);
		}
	});
	it('turns away from the leader when both are at one height', () => {
		const flat: Road = {
			points: smooth(
				[
					[0, 100],
					[300, 100]
				],
				false
			),
			wide: () => 8
		};
		expect(gapSpot(flat, 0.9, { w: 500, h: 200 }, 70, 17)[0]).toBeCloseTo(270 - 27 - 70);
	});
});

describe('the tug of war', () => {
	it('pulls towards the better one, at most a fifth of the width', () => {
		expect(pull(110, 100)).toBeCloseTo(8);
		expect(pull(90, 100)).toBeCloseTo(-8);
		expect(pull(300, 100)).toBe(20);
		expect(pull(10, 100)).toBe(-20);
	});
	it('stays in the middle when a value is missing', () => {
		expect([pull(null, 100), pull(100, null), pull(100, 0)]).toEqual([0, 0, 0]);
	});
	it('draws one closed side', () => {
		const d = tugOfWar([0, 10, -10], 300, 300);
		expect(d).toBe(
			'M-2 -2H150V0C150 18 150 0 150 18V82C150 100 180 100 180 118V182C180 200 120 200 120 218V302H-2z'
		);
	});
});

it('draws the year as an area, a missing day a gap and not the floor', () => {
	expect(area([10, null, 20], 100, 50, 20)).toBe('M0 25L0 50L0 50zM100 0L100 50L100 50z');
	expect(area([10, 20, null, 20], 150, 50, 20)).toBe(
		'M0 25L50 0L50 50L0 50zM150 0L150 50L150 50z'
	);
	expect(area([10], 100, 50, 20)).not.toContain('NaN');
});
