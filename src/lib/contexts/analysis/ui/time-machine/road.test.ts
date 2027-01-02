// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { area, ease, race } from './road';

describe('the race', () => {
	it('puts the faster one at the flag and the other where they are then', () => {
		expect(race(100, 125)).toEqual({ now: 1, then: 0.8 });
		expect(race(200, 100)).toEqual({ now: 0.5, then: 1 });
	});
	it('ends level at equal times', () => {
		expect(race(100, 100)).toEqual({ now: 1, then: 1 });
	});
	it('leaves out who has no time', () => {
		expect(race(100, null)).toEqual({ now: 1, then: null });
		expect(race(null, 100)).toEqual({ now: null, then: 1 });
		expect(race(null, null)).toEqual({ now: null, then: null });
	});
	it('starts and stops gently', () => {
		expect([0, 0.25, 0.5, 0.75, 1].map(ease)).toEqual([0, 0.125, 0.5, 0.875, 1]);
	});
});

it('draws the year as an area, a missing day a gap and not the floor', () => {
	expect(area([10, null, 20], 100, 50, 20)).toBe('M0 25L0 50L0 50zM100 0L100 50L100 50z');
	expect(area([10, 20, null, 20], 150, 50, 20)).toBe('M0 25L50 0L50 50L0 50zM150 0L150 50L150 50z');
	expect(area([10], 100, 50, 20)).not.toContain('NaN');
});
it('draws only the top of the hill when asked', () => {
	expect(area([10, null, 20, 10], 150, 50, 20, true)).toBe('M0 25M100 0L150 25');
});
