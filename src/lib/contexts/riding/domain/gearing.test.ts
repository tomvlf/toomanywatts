// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_GEAR,
	GEAR_COUNT,
	GEAR_RATIOS,
	gearLabel,
	ratioOf,
	setGear,
	shift,
	wheelSpeed
} from './gearing';

describe('gear table', () => {
	it('has 24 rising ratios from 0.75 to 4.8', () => {
		expect(GEAR_RATIOS).toHaveLength(GEAR_COUNT);
		expect(GEAR_RATIOS[0]).toBe(0.75);
		expect(GEAR_RATIOS[GEAR_COUNT - 1]).toBe(4.8);
		for (let i = 1; i < GEAR_COUNT; i++)
			expect(GEAR_RATIOS[i]!).toBeGreaterThan(GEAR_RATIOS[i - 1]!);
	});

	it('keeps each step about the same share, so every shift feels alike', () => {
		const shares = GEAR_RATIOS.slice(1).map((r, i) => r / GEAR_RATIOS[i]!);
		for (const share of shares) expect(share).toBeCloseTo(1.084, 1);
	});

	it('starts in gear 12 of 24', () => {
		expect(gearLabel(DEFAULT_GEAR)).toBe('12/24');
		expect(ratioOf(DEFAULT_GEAR)).toBe(1.82);
		expect(wheelSpeed(90, DEFAULT_GEAR)).toBeCloseTo(20.6, 1);
	});
});

describe('shift', () => {
	it('moves one gear at a time', () => {
		expect(shift(11, 1)).toEqual({ gear: 12, limited: false });
		expect(shift(11, -1)).toEqual({ gear: 10, limited: false });
	});

	it('stops at both ends of the table and says so', () => {
		expect(shift(GEAR_COUNT - 1, 1)).toEqual({ gear: GEAR_COUNT - 1, limited: true });
		expect(shift(0, -1)).toEqual({ gear: 0, limited: true });
		expect(shift(22, 5)).toEqual({ gear: 23, limited: true });
	});
});

describe('setGear', () => {
	it('accepts an index inside the table and refuses anything else', () => {
		expect(setGear(0)).toEqual({ ok: true, value: 0 });
		expect(setGear(23)).toEqual({ ok: true, value: 23 });
		for (const bad of [-1, 24, 1.5, Number.NaN])
			expect(setGear(bad)).toEqual({ ok: false, error: 'Choose a gear from 1 to 24.' });
	});
});

describe('wheelSpeed', () => {
	it('turns cadence and gear into road speed', () => {
		// 90 rpm × 4.8 × 2.1 m = 907 m/min = 54.4 km/h.
		expect(wheelSpeed(90, GEAR_COUNT - 1)).toBeCloseTo(54.43, 1);
		expect(wheelSpeed(90, 0)).toBeCloseTo(8.51, 1);
	});

	it('is faster in a harder gear at the same cadence', () => {
		expect(wheelSpeed(85, 12)!).toBeGreaterThan(wheelSpeed(85, 11)!);
	});

	it('reads a measured stop as 0 and a missing cadence as null', () => {
		expect(wheelSpeed(0, 11)).toBe(0);
		expect(wheelSpeed(null, 11)).toBeNull();
		expect(wheelSpeed(Number.NaN, 11)).toBeNull();
		expect(wheelSpeed(-5, 11)).toBeNull();
	});
});
