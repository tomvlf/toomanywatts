// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { dayName, longDate, monthName, shortDay, weekdayLong } from './format';

describe('monthName', () => {
	it('names the month alone when it is in the current year', () => {
		expect(monthName('2026-12', '2026-12-26')).toBe('December');
		expect(monthName('2026-01', '2026-12-26')).toBe('January');
	});

	it('adds the year when the month is in another year', () => {
		expect(monthName('2025-12', '2026-12-26')).toBe('December 2025');
		expect(monthName('2027-01', '2026-12-26')).toBe('January 2027');
	});
});

describe('dayName', () => {
	it('names today, tomorrow and yesterday', () => {
		expect(dayName('2026-12-26', '2026-12-26')).toBe('Today');
		expect(dayName('2026-12-27', '2026-12-26')).toBe('Tomorrow');
		expect(dayName('2026-12-25', '2026-12-26')).toBe('Yesterday');
	});

	it('names a nearby day with its weekday and date', () => {
		expect(dayName('2026-12-24', '2026-12-26')).toBe('Thu 24 Dec');
		expect(dayName('2026-12-30', '2026-12-26')).toBe('Wed 30 Dec');
	});

	it('adds the year only beyond 200 days away', () => {
		// 14 July 2027 is exactly 200 days after 26 December 2026.
		expect(dayName('2027-07-14', '2026-12-26')).toBe('Wed 14 Jul');
		expect(dayName('2027-07-15', '2026-12-26')).toBe('Thu, 15 Jul 2027');
		expect(dayName('2026-06-01', '2026-12-26')).toBe('Mon, 1 Jun 2026');
	});
});

describe('shortDay', () => {
	it('names the day briefly, whatever the year', () => {
		expect(shortDay('2026-12-24')).toBe('Thu 24 Dec');
		expect(shortDay('2027-01-01')).toBe('Fri 1 Jan');
	});
});

describe('longDate', () => {
	it('names the full date for the aria-label', () => {
		expect(longDate('2026-12-26')).toBe('Saturday, 26 December 2026');
	});
});

describe('weekdayLong', () => {
	it('names the weekday in full', () => {
		expect(weekdayLong('2026-12-25')).toBe('Friday');
		expect(weekdayLong('2026-12-26')).toBe('Saturday');
	});
});
