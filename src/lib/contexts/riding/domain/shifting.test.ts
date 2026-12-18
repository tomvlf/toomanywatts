// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { DEFAULT_GEAR } from './gearing';
import { MAX_SHIFT_WATTS, shiftCommand, shiftTarget } from './shifting';
import { BAILOUT_RESISTANCE, NO_BAILOUT } from './trainer-control';

describe('shiftTarget', () => {
	it('rises with a harder gear, a higher cadence and a steeper grade', () => {
		const base = shiftTarget(90, DEFAULT_GEAR, 0, 84)!;
		expect(shiftTarget(90, DEFAULT_GEAR + 1, 0, 84)!).toBeGreaterThan(base);
		expect(shiftTarget(95, DEFAULT_GEAR, 0, 84)!).toBeGreaterThan(base);
		expect(shiftTarget(90, DEFAULT_GEAR, 4, 84)!).toBeGreaterThan(base);
	});

	it('gives a plausible flat-road target in the starting gear', () => {
		// 90 rpm in gear 12 is about 21 km/h: an easy spin.
		expect(shiftTarget(90, DEFAULT_GEAR, 0, 84)).toBeGreaterThan(40);
		expect(shiftTarget(90, DEFAULT_GEAR, 0, 84)).toBeLessThan(90);
	});

	it('never asks for more than the cap', () => {
		expect(shiftTarget(200, 23, 20, 120)).toBe(MAX_SHIFT_WATTS);
	});

	it('gives null without cadence or mass, so the last target holds', () => {
		expect(shiftTarget(null, DEFAULT_GEAR, 0, 84)).toBeNull();
		expect(shiftTarget(90, DEFAULT_GEAR, 0, null)).toBeNull();
	});
});

describe('shiftCommand', () => {
	it('sends the ERG target, or the light resistance during a bailout', () => {
		expect(shiftCommand(150, NO_BAILOUT)).toEqual({ mode: 'erg', value: 150 });
		expect(shiftCommand(150, { active: true, streak: 0, sensed: true })).toEqual({
			mode: 'resistance',
			value: BAILOUT_RESISTANCE
		});
		expect(shiftCommand(null, NO_BAILOUT)).toBeNull();
	});
});
