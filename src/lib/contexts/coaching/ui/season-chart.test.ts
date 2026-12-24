// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { wholeMinutes, weekRange } from './season-chart';

it('formats durations and dates', () => {
	expect(wholeMinutes(99.5)).toBe(100);
	expect(weekRange({ startDate: '2026-02-12', endDate: '2026-02-18' })).toBe('12–18 Feb');
	expect(weekRange({ startDate: '2026-02-26', endDate: '2026-03-04' })).toBe('26 Feb – 4 Mar');
	expect(weekRange({ startDate: '2026-03-04', endDate: '2026-03-04' })).toBe('4 Mar');
});
