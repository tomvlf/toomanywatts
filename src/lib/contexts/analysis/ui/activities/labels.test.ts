// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { periodAt } from '../../application/queries/activity-calendar';
import {
	blockButtonName,
	formatClimbing,
	formatCount,
	formatDistance,
	formatTime,
	formatTimePartial,
	periodName,
	summaryLine
} from './labels';

const LOCALE = 'en-GB';
const TODAY = '2026-12-24';

describe('formatTime', () => {
	it('writes minutes, hours with zero-padded minutes, and plain hours from 100', () => {
		expect(formatTime(null, LOCALE)).toBe('--');
		expect(formatTime(0, LOCALE)).toBe('0m');
		expect(formatTime(45, LOCALE)).toBe('45m');
		expect(formatTime(59, LOCALE)).toBe('59m');
		expect(formatTime(60, LOCALE)).toBe('1h 00m');
		expect(formatTime(65, LOCALE)).toBe('1h 05m');
		expect(formatTime(305, LOCALE)).toBe('5h 05m');
		expect(formatTime(599, LOCALE)).toBe('9h 59m');
		expect(formatTime(6000, LOCALE)).toBe('100h');
		expect(formatTime(385 * 60, LOCALE)).toBe('385h');
	});
});

describe('formatTimePartial', () => {
	it('adds + and an "at least" label when values are missing', () => {
		expect(formatTimePartial(305, 0, LOCALE)).toEqual({ text: '5h 05m', label: '5h 05m' });
		expect(formatTimePartial(305, 2, LOCALE)).toEqual({ text: '5h 05m+', label: 'at least 5h 05m' });
		expect(formatTimePartial(null, 3, LOCALE)).toEqual({ text: '--', label: '--' });
	});
});

describe('formatDistance', () => {
	it('writes one decimal under 100 km and whole numbers from 100', () => {
		expect(formatDistance(null, LOCALE)).toBe('--');
		expect(formatDistance(0, LOCALE)).toBe('0 km');
		expect(formatDistance(5, LOCALE)).toBe('5 km');
		expect(formatDistance(70.6, LOCALE)).toBe('70.6 km');
		expect(formatDistance(99.94, LOCALE)).toBe('99.9 km');
		expect(formatDistance(100, LOCALE)).toBe('100 km');
		expect(formatDistance(375.4, LOCALE)).toBe('375 km');
	});
});

describe('formatClimbing', () => {
	it('writes whole metres with "up"', () => {
		expect(formatClimbing(null, LOCALE)).toBe('--');
		expect(formatClimbing(0, LOCALE)).toBe('0 m up');
		expect(formatClimbing(575, LOCALE)).toBe('575 m up');
		expect(formatClimbing(1234.6, LOCALE)).toBe('1,235 m up');
	});
});

describe('formatCount', () => {
	it('singular and plural', () => {
		expect(formatCount(0, LOCALE)).toBe('0 activities');
		expect(formatCount(1, LOCALE)).toBe('1 activity');
		expect(formatCount(4, LOCALE)).toBe('4 activities');
	});
});

describe('periodName', () => {
	it('names the current and previous week', () => {
		expect(periodName(periodAt('week', TODAY), TODAY, LOCALE)).toBe('This week');
		expect(periodName(periodAt('week', '2026-12-17'), TODAY, LOCALE)).toBe('Last week');
	});

	it('names other weeks by their dates, without a year', () => {
		// A week within one month
		expect(periodName(periodAt('week', '2026-12-10'), TODAY, LOCALE)).toBe('7–13 Dec');
		// A week spanning two months
		expect(periodName(periodAt('week', '2026-11-30'), TODAY, LOCALE)).toBe('30 Nov – 6 Dec');
		// A week in a different year gains the year on the end date
		expect(periodName(periodAt('week', '2025-12-24'), TODAY, LOCALE)).toBe('22–28 Dec 2025');
	});

	it('names a month, with the year when it is not this year', () => {
		expect(periodName(periodAt('month', TODAY), TODAY, LOCALE)).toBe('December');
		expect(periodName(periodAt('month', '2026-06-15'), TODAY, LOCALE)).toBe('June');
		expect(periodName(periodAt('month', '2025-12-15'), TODAY, LOCALE)).toBe('December 2025');
	});

	it('names a year by its number', () => {
		expect(periodName(periodAt('year', TODAY), TODAY, LOCALE)).toBe('2026');
		expect(periodName(periodAt('year', '2024-03-01'), TODAY, LOCALE)).toBe('2024');
	});
});

describe('blockButtonName', () => {
	it('names a day in a week with its full date and time', () => {
		expect(blockButtonName('week', '2026-12-24', '2026-12-24', 147, LOCALE)).toBe(
			'Thursday 24 December, 2h 27m'
		);
		expect(blockButtonName('week', '2026-12-24', '2026-12-24', null, LOCALE)).toBe(
			'Thursday 24 December, --'
		);
	});

	it('names a week button in a month', () => {
		expect(blockButtonName('month', '2026-12-14', '2026-12-20', 417, LOCALE)).toBe(
			'14 to 20 December, 6h 57m'
		);
		// A week spanning two months
		expect(blockButtonName('month', '2026-11-30', '2026-12-06', 120, LOCALE)).toBe(
			'30 Nov to 6 Dec, 2h 00m'
		);
	});

	it('names a month in a year', () => {
		expect(blockButtonName('year', '2026-06-01', '2026-06-30', 2290, LOCALE)).toBe(
			'June, 38h 10m'
		);
	});
});

describe('summaryLine', () => {
	it('joins the measured parts and leaves out the missing ones', () => {
		expect(summaryLine({ distanceKm: 70.6, climbingM: 575, count: 4 }, LOCALE)).toBe(
			'70.6 km · 575 m up · 4 activities'
		);
		expect(summaryLine({ distanceKm: null, climbingM: 575, count: 4 }, LOCALE)).toBe(
			'575 m up · 4 activities'
		);
		expect(summaryLine({ distanceKm: 70.6, climbingM: null, count: 0 }, LOCALE)).toBe('70.6 km');
		expect(summaryLine({ distanceKm: null, climbingM: null, count: 0 }, LOCALE)).toBe('');
	});
});
