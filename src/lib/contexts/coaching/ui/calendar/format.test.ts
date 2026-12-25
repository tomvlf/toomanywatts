// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { dayName, longDate, monthName, shortDay, weekdayLong } from './format';

it('names the shown month, with the year when it is not the current one', () => {
	expect(monthName('2026-12', '2026-12-16')).toBe('December');
	expect(monthName('2027-01', '2026-12-16')).toBe('January 2027');
	expect(monthName('2025-12', '2026-12-16')).toBe('December 2025');
});

it('names the chosen day: Today, Tomorrow, Yesterday, else a short date', () => {
	expect(dayName('2026-12-16', '2026-12-16')).toBe('Today');
	expect(dayName('2026-12-17', '2026-12-16')).toBe('Tomorrow');
	expect(dayName('2026-12-15', '2026-12-16')).toBe('Yesterday');
	expect(dayName('2026-12-26', '2026-12-16')).toBe('Sat 26 Dec');
	// Far away the year joins, so two years never read alike.
	expect(dayName('2027-12-26', '2026-12-16')).toBe('Sun, 26 Dec 2027');
});

it('gives the short day, the card its long date and the weekday in full', () => {
	expect(shortDay('2026-12-24')).toBe('Thu 24 Dec');
	expect(longDate('2026-12-26')).toBe('Saturday, 26 December 2026');
	expect(weekdayLong('2026-12-18')).toBe('Friday');
});
