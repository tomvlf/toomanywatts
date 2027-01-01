// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { PmcPoint } from '../../application/queries/progress';
import { bottleFill, formShare, formStatus } from './bottle';

const DAY = 86_400_000;
const day = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const point = (iso: string, ctl: number | null, tsb: number | null): PmcPoint => ({
	day: day(iso),
	load: 0,
	ctl,
	atl: ctl === null || tsb === null ? null : ctl - tsb,
	tsb
});
/** Consecutive days from `from` to `to`, both inclusive, with constant values. */
function series(from: string, to: string, ctl = 50, tsb = 10): PmcPoint[] {
	const days: PmcPoint[] = [];
	for (let d = day(from); d <= day(to); d++) {
		days.push({ day: d, load: 0, ctl, atl: ctl - tsb, tsb });
	}
	return days;
}
const iso = (d: PmcPoint) => new Date(d.day * DAY).toISOString().slice(0, 10);

describe('formShare and formStatus', () => {
	it('reads form as a share of fitness', () => {
		expect(formShare(point('2026-01-01', 50, -10))).toBe(-20);
	});

	it('is null without a point, without values, or with no fitness', () => {
		expect(formShare(null)).toBeNull();
		expect(formShare(point('2026-01-01', null, null))).toBeNull();
		expect(formShare(point('2026-01-01', 0, 5))).toBeNull();
	});

	it('names the bands at their boundaries', () => {
		const at = (share: number) => formStatus(point('2026-01-01', 100, share)).word;
		expect(at(-30.0001)).toBe('Very tired');
		expect(at(-30)).toBe('Training well');
		expect(at(-10)).toBe('In balance');
		expect(at(5)).toBe('Fresh');
		expect(at(20)).toBe('Very fresh');
		expect(at(0)).toBe('In balance');
	});

	it('gives no verdict on too little fitness, such as a first ride', () => {
		expect(formStatus(point('2026-01-01', 1.4, -7)).word).toBe('Little load');
		expect(formStatus(point('2026-01-01', 5, -2)).word).toBe('Very tired');
	});

	it('has an honest empty state without a day or an estimate', () => {
		expect(formStatus(null)).toEqual({
			word: 'No load yet',
			line: 'Record or import an activity to start'
		});
		expect(formStatus(point('2026-01-01', null, null)).word).toBe('--');
	});
});

describe('bottle size and fill', () => {
	it('fills from 5% when worn out to 96% when rested', () => {
		expect(bottleFill(point('2026-01-01', 100, -100))).toBe(0.05);
		expect(bottleFill(point('2026-01-01', 100, 100))).toBe(0.96);
		expect(bottleFill(point('2026-01-01', 100, 0))).toBeCloseTo(0.5);
		expect(bottleFill(null)).toBe(0);
		expect(bottleFill(point('2026-01-01', null, null))).toBe(0);
	});
});
