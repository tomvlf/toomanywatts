// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	formatDate,
	formatDateTime,
	formatDayNumber,
	formatKm,
	formatKmRange,
	formatNumber,
	formatTime,
	hours,
	shortHours
} from './format';

describe('formatDate', () => {
	it('writes a calendar day the same in every form, without a comma', () => {
		expect(formatDate('2027-02-04')).toBe('4 Feb 2027');
		expect(formatDate('2027-02-04', 'day')).toBe('4 Feb');
		expect(formatDate('2027-02-04', 'weekdayDay')).toBe('Thu 4 Feb');
		expect(formatDate('2027-02-04', 'weekdayDateLong')).toBe('Thursday 4 February 2027');
		expect(formatDate('2027-02-04', 'monthYear')).toBe('February 2027');
	});
	it('keeps a calendar day whatever the time zone and reads a moment in one', () => {
		expect(formatDate('2027-02-04', 'day', 'Pacific/Auckland')).toBe('4 Feb');
		const late = Date.UTC(2027, 1, 4, 23, 30);
		expect(formatDate(late, 'day', 'UTC')).toBe('4 Feb');
		expect(formatDate(late, 'day', 'Europe/Brussels')).toBe('5 Feb');
	});
	it('says -- for a date it cannot read', () => {
		expect(formatDate(null)).toBe('--');
		expect(formatDate('soon')).toBe('--');
	});
	it('adds the time after a comma', () => {
		expect(formatDateTime(Date.UTC(2027, 1, 4, 18, 4), 'weekdayDate', 'UTC')).toBe(
			'Thu 4 Feb 2027, 18:04'
		);
	});
	it('reads a day number', () => {
		expect(formatDayNumber(0)).toBe('1 Jan 1970');
	});
	it('writes a clock time in the time zone it is given', () => {
		const late = Date.UTC(2027, 1, 4, 23, 30);
		expect(formatTime(late, 'UTC')).toBe('23:30');
		expect(formatTime(late, 'Europe/Brussels')).toBe('00:30');
	});
});

it('writes durations as hours and minutes', () => {
	expect([45, 60, 75, 119.7, 0, null].map(hours)).toEqual([
		'45 min',
		'1 h',
		'1 h 15',
		'2 h',
		'0 min',
		'--'
	]);
	expect([45, 75, null].map(shortHours)).toEqual(['45', '1:15', '--']);
});

it('sets thousands apart', () => {
	expect(formatNumber(1304.6)).toBe('1,305');
	expect(formatNumber(56.93, 1)).toBe('56.9');
	expect(formatNumber(56, 1, true)).toBe('56.0');
});

it('writes a distance and a part of a road', () => {
	expect([42_000, 8_420, 99_960, 120_400].map(formatKm)).toEqual(['42', '8.4', '100', '120']);
	expect(formatKmRange(12_000, 34_500)).toBe('12 to 34.5 km');
});
