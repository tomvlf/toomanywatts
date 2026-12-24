// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { when } from './when';

const DAY = 24 * 60 * 60 * 1000;
// A fixed "now": 2026-06-15 12:00 UTC (a Monday).
const NOW = new Date('2026-06-15T12:00:00Z').getTime();

describe('when', () => {
	it('says today for a timestamp earlier the same day', () => {
		expect(when(NOW - 1000, NOW)).toBe('today');
	});

	it('says yesterday for a timestamp the previous day', () => {
		expect(when(NOW - DAY, NOW)).toBe('yesterday');
	});

	it('says the weekday within six days', () => {
		// 3 days ago = Friday.
		const friday = NOW - 3 * DAY;
		expect(when(friday, NOW)).toBe('Friday');
	});

	it('says the date beyond six days', () => {
		const longAgo = NOW - 10 * DAY;
		const result = when(longAgo, NOW);
		expect(result).toMatch(/\d+ \w+/);
	});
});
