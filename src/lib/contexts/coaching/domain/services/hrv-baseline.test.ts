// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { MorningHrv } from '../model';
import { addDays } from './dates';
import { hrvBaseline } from './hrv-baseline';

const today = '2026-03-01';
/** Mornings ending today, oldest first: `values[i]` is HRV on day i. */
const mornings = (values: readonly (number | null)[], end = today): MorningHrv[] =>
	values.map((hrv, index) => ({
		day: addDays(end, index - values.length + 1),
		hrv,
		restingHr: 50
	}));
// Day-to-day spread like real mornings (ln rMSSD SD near 0.14).
const steady = (days: number) => Array.from({ length: days }, (_, i) => 50 + (i % 6) * 5);

describe('hrvBaseline', () => {
	it('is normal when the last week matches the 60 days', () => {
		const result = hrvBaseline(mornings(steady(60)), today);
		expect(result).toMatchObject({ status: 'normal', readings: 60 });
	});

	it('is low when the 7-day mean drops more than half a robust standard deviation', () => {
		const result = hrvBaseline(mornings([...steady(53), 45, 45, 45, 45, 45, 45, 45]), today);
		expect(result.status).toBe('low');
		if (result.status !== 'low') return;
		expect(result.recent).toBeCloseTo(Math.log(45), 6);
		expect(result.recent).toBeLessThan(result.median - 0.5 * result.robustSd);
	});

	it('stays normal for a single low morning', () => {
		const result = hrvBaseline(mornings([...steady(59), 45]), today);
		expect(result.status).toBe('normal');
	});

	it('needs 14 readings in 60 days', () => {
		expect(hrvBaseline(mornings(steady(13)), today)).toEqual({
			status: 'unavailable',
			reason: 'HRV needs 14 morning readings in 60 days; 13 found.'
		});
	});

	it('skips missing values and readings outside the 60 days', () => {
		const old = mornings(steady(30), addDays(today, -60));
		const gaps = mornings([...steady(10), null, null, null, null]);
		expect(hrvBaseline([...old, ...gaps], today)).toMatchObject({
			status: 'unavailable',
			reason: 'HRV needs 14 morning readings in 60 days; 10 found.'
		});
	});

	it('needs a reading in the last 3 days', () => {
		const stale = mornings(steady(20), addDays(today, -3));
		expect(hrvBaseline(stale, today)).toEqual({
			status: 'unavailable',
			reason: 'The newest HRV reading is older than 3 days.'
		});
	});

	it('needs 3 readings in the last 7 days', () => {
		const values = [...steady(20), null, null, null, null, null, 60, 61];
		expect(hrvBaseline(mornings(values), today)).toEqual({
			status: 'unavailable',
			reason: 'HRV needs 3 readings in the last 7 days; 2 found.'
		});
	});
});

it('does not call a tiny dip of a very steady heart low', () => {
	const flat = (last: number) => [...Array.from({ length: 53 }, () => 60), ...Array(7).fill(last)];
	expect(hrvBaseline(mornings(flat(59.5)), today).status).toBe('normal');
	expect(hrvBaseline(mornings(flat(57)), today).status).toBe('low');
});
