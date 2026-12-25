// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	addDaysToCalendarDay,
	calendarDayDiff,
	calendarDayToEpoch,
	calendarDayWeekday,
	epochToCalendarDay,
	isValidCalendarDay,
	validateTimeZone
} from './calendar-core';

describe('validateTimeZone', () => {
	it('accepts valid IANA names', () => {
		expect(validateTimeZone('Europe/Amsterdam')).toEqual({
			ok: true,
			timeZone: 'Europe/Amsterdam'
		});
		expect(validateTimeZone('UTC')).toEqual({ ok: true, timeZone: 'UTC' });
		expect(validateTimeZone('America/New_York')).toEqual({
			ok: true,
			timeZone: 'America/New_York'
		});
	});

	it('rejects missing or empty zones', () => {
		expect(validateTimeZone(null).ok).toBe(false);
		expect(validateTimeZone(undefined).ok).toBe(false);
		expect(validateTimeZone('').ok).toBe(false);
		expect(validateTimeZone('   ').ok).toBe(false);
	});

	it('rejects invalid IANA names', () => {
		expect(validateTimeZone('Invalid/Zone').ok).toBe(false);
		expect(validateTimeZone('UTC+1').ok).toBe(false);
	});
});

describe('epochToCalendarDay', () => {
	it('converts UTC epoch to UTC calendar day', () => {
		// 2026-12-21T00:00:00Z
		const epoch = Date.UTC(2026, 11, 21, 0, 0, 0);
		expect(epochToCalendarDay(epoch, 'UTC')).toBe('2026-12-21');
	});

	it('handles timezone offsets', () => {
		// 2026-12-21T00:00:00Z is 2026-12-21T01:00:00 in Amsterdam (winter, UTC+1)
		const epoch = Date.UTC(2026, 11, 21, 0, 0, 0);
		expect(epochToCalendarDay(epoch, 'Europe/Amsterdam')).toBe('2026-12-21');
		// But 2026-12-20T23:30:00Z is already 2026-12-21T00:30 in Amsterdam
		const epochLate = Date.UTC(2026, 11, 20, 23, 30, 0);
		expect(epochToCalendarDay(epochLate, 'Europe/Amsterdam')).toBe('2026-12-21');
		expect(epochToCalendarDay(epochLate, 'UTC')).toBe('2026-12-20');
	});

	it('throws on invalid timezone', () => {
		expect(() => epochToCalendarDay(0, 'Invalid/Zone')).toThrow();
	});
});

describe('calendarDayToEpoch', () => {
	it('converts UTC calendar day to epoch', () => {
		const epoch = calendarDayToEpoch('2026-12-21', 'UTC');
		expect(epoch).toBe(Date.UTC(2026, 11, 21, 0, 0, 0));
	});

	it('round-trips with epochToCalendarDay', () => {
		const day = '2026-06-15';
		const epoch = calendarDayToEpoch(day, 'Europe/Amsterdam');
		expect(epochToCalendarDay(epoch, 'Europe/Amsterdam')).toBe(day);
	});

	it.each([
		['spring forward at 02:00', 'Europe/Brussels', '2026-03-29', '2026-03-28T23:00:00Z'],
		['the day after', 'Europe/Brussels', '2026-03-30', '2026-03-29T22:00:00Z'],
		['fall back at 03:00', 'Europe/Brussels', '2026-10-25', '2026-10-24T22:00:00Z'],
		['the day after that', 'Europe/Brussels', '2026-10-26', '2026-10-25T23:00:00Z'],
		['a skipped midnight', 'America/Santiago', '2026-09-06', '2026-09-06T04:00:00Z'],
		['clocks back to 23:00', 'America/Santiago', '2026-04-05', '2026-04-05T04:00:00Z'],
		['a repeated midnight', 'America/Havana', '2026-11-01', '2026-11-01T04:00:00Z']
	])('starts the day at its real first moment: %s', (_, zone, day, start) => {
		const epoch = calendarDayToEpoch(day, zone);
		expect(new Date(epoch).toISOString()).toBe(new Date(start).toISOString());
		expect(epochToCalendarDay(epoch, zone)).toBe(day);
		expect(epochToCalendarDay(epoch - 1, zone)).not.toBe(day);
	});
});

describe('addDaysToCalendarDay', () => {
	it('adds days in UTC', () => {
		expect(addDaysToCalendarDay('2026-12-21', 1, 'UTC')).toBe('2026-12-22');
		expect(addDaysToCalendarDay('2026-12-21', 7, 'UTC')).toBe('2026-12-28');
		expect(addDaysToCalendarDay('2026-12-21', -1, 'UTC')).toBe('2026-12-20');
	});

	it('handles month boundaries', () => {
		expect(addDaysToCalendarDay('2026-12-31', 1, 'UTC')).toBe('2027-01-01');
		expect(addDaysToCalendarDay('2026-01-01', -1, 'UTC')).toBe('2025-12-31');
	});

	it('handles year boundaries', () => {
		expect(addDaysToCalendarDay('2026-12-31', 1, 'UTC')).toBe('2027-01-01');
		expect(addDaysToCalendarDay('2027-01-01', -1, 'UTC')).toBe('2026-12-31');
	});

	it('handles leap years', () => {
		expect(addDaysToCalendarDay('2028-02-28', 1, 'UTC')).toBe('2028-02-29');
		expect(addDaysToCalendarDay('2028-02-29', 1, 'UTC')).toBe('2028-03-01');
		expect(addDaysToCalendarDay('2027-02-28', 1, 'UTC')).toBe('2027-03-01');
	});

	it('handles DST transitions in Europe/Amsterdam', () => {
		// DST starts 2026-03-29 (clocks go forward 02:00 → 03:00)
		// DST ends 2026-10-25 (clocks go back 03:00 → 02:00)
		// Calendar day arithmetic should be unaffected by DST.
		expect(addDaysToCalendarDay('2026-03-28', 1, 'Europe/Amsterdam')).toBe('2026-03-29');
		expect(addDaysToCalendarDay('2026-03-29', 1, 'Europe/Amsterdam')).toBe('2026-03-30');
		expect(addDaysToCalendarDay('2026-10-24', 1, 'Europe/Amsterdam')).toBe('2026-10-25');
		expect(addDaysToCalendarDay('2026-10-25', 1, 'Europe/Amsterdam')).toBe('2026-10-26');
	});
});

describe('calendarDayDiff', () => {
	it('computes differences in UTC', () => {
		expect(calendarDayDiff('2026-12-21', '2026-12-22', 'UTC')).toBe(1);
		expect(calendarDayDiff('2026-12-21', '2026-12-21', 'UTC')).toBe(0);
		expect(calendarDayDiff('2026-12-22', '2026-12-21', 'UTC')).toBe(-1);
		expect(calendarDayDiff('2026-12-01', '2026-12-31', 'UTC')).toBe(30);
	});

	it('handles DST transitions', () => {
		// Across DST start (23-hour day): still 1 calendar day difference
		expect(calendarDayDiff('2026-03-28', '2026-03-29', 'Europe/Amsterdam')).toBe(1);
		expect(calendarDayDiff('2026-03-29', '2026-03-30', 'Europe/Amsterdam')).toBe(1);
		// Across DST end (25-hour day): still 1 calendar day difference
		expect(calendarDayDiff('2026-10-24', '2026-10-25', 'Europe/Amsterdam')).toBe(1);
		expect(calendarDayDiff('2026-10-25', '2026-10-26', 'Europe/Amsterdam')).toBe(1);
	});
});

describe('calendarDayWeekday', () => {
	it('returns correct weekdays in UTC', () => {
		// 2026-12-21 is a Monday
		expect(calendarDayWeekday('2026-12-21', 'UTC')).toBe(1);
		// 2026-12-20 is a Sunday
		expect(calendarDayWeekday('2026-12-20', 'UTC')).toBe(0);
		// 2026-12-26 is a Saturday
		expect(calendarDayWeekday('2026-12-26', 'UTC')).toBe(6);
	});

	it('returns correct weekdays in local timezones', () => {
		expect(calendarDayWeekday('2026-12-21', 'Europe/Amsterdam')).toBe(1);
		expect(calendarDayWeekday('2026-12-21', 'America/New_York')).toBe(1);
	});

	it('keeps the weekday on the day the clocks change', () => {
		// All four are Sundays; local midnight and noon have different offsets on them.
		expect(calendarDayWeekday('2027-03-28', 'Europe/Brussels')).toBe(0);
		expect(calendarDayWeekday('2027-10-31', 'Europe/Brussels')).toBe(0);
		expect(calendarDayWeekday('2027-03-14', 'America/New_York')).toBe(0);
		expect(calendarDayWeekday('2027-09-26', 'Pacific/Auckland')).toBe(0);
	});
});

describe('isValidCalendarDay', () => {
	it('accepts valid dates', () => {
		expect(isValidCalendarDay('2026-12-21')).toBe(true);
		expect(isValidCalendarDay('2028-02-29')).toBe(true);
		expect(isValidCalendarDay('2026-01-01')).toBe(true);
	});

	it('rejects invalid dates', () => {
		expect(isValidCalendarDay('2026-02-30')).toBe(false);
		expect(isValidCalendarDay('2027-02-29')).toBe(false);
		expect(isValidCalendarDay('2026-13-01')).toBe(false);
		expect(isValidCalendarDay('2026-00-01')).toBe(false);
		expect(isValidCalendarDay('not-a-date')).toBe(false);
		expect(isValidCalendarDay('2026-1-1')).toBe(false);
	});
});
