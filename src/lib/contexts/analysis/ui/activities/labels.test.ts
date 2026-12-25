// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { periodAt } from '../../application/queries/activity-calendar';
import {
	blockButtonName,
	columnLabel,
	dayShort,
	dayTitle,
	formatClimbing,
	formatCount,
	formatDistance,
	formatSpeed,
	formatTime,
	formatTimePartial,
	formatUp,
	mainValue,
	monthTitle,
	periodName,
	periodTitle,
	summaryParts,
	weekdayShort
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
		expect(formatTimePartial(305, 2, LOCALE)).toEqual({
			text: '5h 05m+',
			label: 'at least 5h 05m'
		});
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
		// Intl.formatRange puts thin spaces (\u2009) around the dash in en-GB.
		// A week within one month
		expect(periodName(periodAt('week', '2026-12-10'), TODAY, LOCALE)).toBe(
			'7\u2009\u2013\u200913 Dec'
		);
		// A week spanning two months
		expect(periodName(periodAt('week', '2026-11-30'), TODAY, LOCALE)).toBe(
			'30 Nov\u2009\u2013\u20096 Dec'
		);
		// A week in a different year carries no year: the year stands beside it
		expect(periodName(periodAt('week', '2025-12-24'), TODAY, LOCALE)).toBe(
			'22\u2009\u2013\u200928 Dec'
		);
	});

	it('names a month, without a year', () => {
		expect(periodName(periodAt('month', TODAY), TODAY, LOCALE)).toBe('December');
		expect(periodName(periodAt('month', '2026-06-15'), TODAY, LOCALE)).toBe('June');
		expect(periodName(periodAt('month', '2025-12-15'), TODAY, LOCALE)).toBe('December');
	});

	it('names a year by its number', () => {
		expect(periodName(periodAt('year', TODAY), TODAY, LOCALE)).toBe('2026');
		expect(periodName(periodAt('year', '2024-03-01'), TODAY, LOCALE)).toBe('2024');
	});
});

describe('periodTitle', () => {
	it('repeats the name where the year stands beside it', () => {
		expect(periodTitle(periodAt('week', '2026-12-10'), TODAY, LOCALE)).toBe(
			'7\u2009\u2013\u200913 Dec'
		);
		expect(periodTitle(periodAt('month', '2026-06-15'), TODAY, LOCALE)).toBe('June');
		expect(periodTitle(periodAt('year', '2025-03-01'), TODAY, LOCALE)).toBe('2025');
	});

	it('adds the year where it does not stand beside it', () => {
		expect(periodTitle(periodAt('week', '2025-12-24'), TODAY, LOCALE)).toBe(
			'22\u2009\u2013\u200928 Dec 2025'
		);
		expect(periodTitle(periodAt('month', '2025-12-15'), TODAY, LOCALE)).toBe('December 2025');
	});
});

describe('day and month names', () => {
	it('names a month, with the year when it is not this year', () => {
		expect(monthTitle('2026-12-01', TODAY, LOCALE)).toBe('December');
		expect(monthTitle('2025-12-01', TODAY, LOCALE)).toBe('December 2025');
	});

	it('names a day in full, short, and by its weekday', () => {
		expect(dayTitle('2026-12-24', LOCALE)).toBe('Thursday, 24 December 2026');
		expect(dayShort('2026-12-24', LOCALE)).toBe('Thu, 24 Dec 2026');
		expect(weekdayShort('2026-12-24', LOCALE)).toBe('Thu');
	});

	it('labels a column by its unit', () => {
		expect(columnLabel('week', '2026-12-24', true, LOCALE)).toBe('Thu');
		expect(columnLabel('month', '2026-12-24', true, LOCALE)).toBe('24');
		expect(columnLabel('year', '2026-06-01', true, LOCALE)).toBe('Jun');
		expect(columnLabel('year', '2026-06-01', false, LOCALE)).toBe('J');
	});
});

describe('row values', () => {
	it('writes climbing in a column of its own', () => {
		expect(formatUp(null, LOCALE)).toBe('--');
		expect(formatUp(575, LOCALE)).toBe('575 m');
		expect(formatUp(1234.6, LOCALE)).toBe('1,235 m');
	});

	it('writes a run as pace and any other sport as km/h', () => {
		expect(formatSpeed('ride', null, LOCALE)).toBe('--');
		expect(formatSpeed('ride', 0, LOCALE)).toBe('--');
		expect(formatSpeed('ride', 25, LOCALE)).toBe('25.0 km/h');
		expect(formatSpeed('run', 10, LOCALE)).toBe('6:00 /km');
	});

	it('shows the distance, else the time', () => {
		expect(mainValue(70.6, 45, LOCALE)).toBe('70.6 km');
		expect(mainValue(null, 45, LOCALE)).toBe('45m');
		expect(mainValue(null, null, LOCALE)).toBe('--');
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
		expect(blockButtonName('year', '2026-06-01', '2026-06-30', 2290, LOCALE)).toBe('June, 38h 10m');
	});
});

describe('summaryParts', () => {
	const totals = (
		activities: number,
		distanceM: { sum: number | null; missing: number },
		elevationGainM: { sum: number | null; missing: number }
	) => ({ activities, distanceM, elevationGainM });

	it('says there are none when the period has no activities', () => {
		expect(
			summaryParts(totals(0, { sum: null, missing: 0 }, { sum: null, missing: 0 }), LOCALE)
		).toEqual([{ text: 'No activities', label: 'No activities' }]);
	});

	it('lists the measured parts and leaves out the unmeasured ones', () => {
		expect(
			summaryParts(totals(4, { sum: 70600, missing: 0 }, { sum: 575, missing: 0 }), LOCALE)
		).toEqual([
			{ text: '70.6 km', label: '70.6 km' },
			{ text: '575 m up', label: '575 m up' },
			{ text: '4 activities', label: '4 activities' }
		]);
		expect(
			summaryParts(totals(4, { sum: null, missing: 4 }, { sum: 575, missing: 0 }), LOCALE)
		).toEqual([
			{ text: '575 m up', label: '575 m up' },
			{ text: '4 activities', label: '4 activities' }
		]);
	});

	it('marks a part nothing fully measured with + and an "at least" label', () => {
		expect(
			summaryParts(totals(4, { sum: 70600, missing: 1 }, { sum: null, missing: 0 }), LOCALE)
		).toEqual([
			{ text: '70.6 km+', label: 'at least 70.6 km' },
			{ text: '4 activities', label: '4 activities' }
		]);
	});
});
