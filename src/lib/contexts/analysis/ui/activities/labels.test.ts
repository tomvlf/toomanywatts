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
	weekdayShort,
	blockValue
} from './labels';

const TODAY = '2026-12-24';

describe('formatTime', () => {
	it('writes minutes, hours with zero-padded minutes, and plain hours from 100', () => {
		expect(formatTime(null)).toBe('--');
		expect(formatTime(0)).toBe('0 min');
		expect(formatTime(45)).toBe('45 min');
		expect(formatTime(59)).toBe('59 min');
		expect(formatTime(60)).toBe('1 h');
		expect(formatTime(65)).toBe('1 h 05');
		expect(formatTime(305)).toBe('5 h 05');
		expect(formatTime(599)).toBe('9 h 59');
		expect(formatTime(6000)).toBe('100 h');
		expect(formatTime(385 * 60)).toBe('385 h');
	});
});

describe('formatTimePartial', () => {
	it('adds + and an "at least" label when values are missing', () => {
		expect(formatTimePartial(305, 0)).toEqual({ text: '5 h 05', label: '5 h 05' });
		expect(formatTimePartial(305, 2)).toEqual({
			text: '5 h 05+',
			label: 'at least 5 h 05'
		});
		expect(formatTimePartial(null, 3)).toEqual({ text: '--', label: '--' });
	});
});

describe('formatDistance', () => {
	it('writes one decimal under 100 km and whole numbers from 100', () => {
		expect(formatDistance(null)).toBe('--');
		expect(formatDistance(0)).toBe('0 km');
		expect(formatDistance(5)).toBe('5 km');
		expect(formatDistance(70.6)).toBe('70.6 km');
		expect(formatDistance(99.94)).toBe('99.9 km');
		expect(formatDistance(100)).toBe('100 km');
		expect(formatDistance(375.4)).toBe('375 km');
	});
});

describe('formatClimbing', () => {
	it('writes whole metres with "up"', () => {
		expect(formatClimbing(null)).toBe('--');
		expect(formatClimbing(0)).toBe('0 m up');
		expect(formatClimbing(575)).toBe('575 m up');
		expect(formatClimbing(1234.6)).toBe('1,235 m up');
	});
});

describe('formatCount', () => {
	it('singular and plural', () => {
		expect(formatCount(0)).toBe('0 activities');
		expect(formatCount(1)).toBe('1 activity');
		expect(formatCount(4)).toBe('4 activities');
	});
});

describe('periodName', () => {
	it('names the current and previous week', () => {
		expect(periodName(periodAt('week', TODAY), TODAY)).toBe('This week');
		expect(periodName(periodAt('week', '2026-12-17'), TODAY)).toBe('Last week');
	});

	it('names other weeks by their dates, without a year', () => {
		// A week within one month
		expect(periodName(periodAt('week', '2026-12-10'), TODAY)).toBe('7–13 Dec');
		// A week spanning two months
		expect(periodName(periodAt('week', '2026-11-30'), TODAY)).toBe('30 Nov – 6 Dec');
		// A week in a different year carries no year: the year stands beside it
		expect(periodName(periodAt('week', '2025-12-24'), TODAY)).toBe('22–28 Dec');
	});

	it('names a month, without a year', () => {
		expect(periodName(periodAt('month', TODAY), TODAY)).toBe('December');
		expect(periodName(periodAt('month', '2026-06-15'), TODAY)).toBe('June');
		expect(periodName(periodAt('month', '2025-12-15'), TODAY)).toBe('December');
	});

	it('names a year by its number', () => {
		expect(periodName(periodAt('year', TODAY), TODAY)).toBe('2026');
		expect(periodName(periodAt('year', '2024-03-01'), TODAY)).toBe('2024');
	});
});

describe('periodTitle', () => {
	it('repeats the name where the year stands beside it', () => {
		expect(periodTitle(periodAt('week', '2026-12-10'), TODAY)).toBe('7–13 Dec');
		expect(periodTitle(periodAt('month', '2026-06-15'), TODAY)).toBe('June');
		expect(periodTitle(periodAt('year', '2025-03-01'), TODAY)).toBe('2025');
	});

	it('adds the year where it does not stand beside it', () => {
		expect(periodTitle(periodAt('week', '2025-12-24'), TODAY)).toBe('22–28 Dec 2025');
		expect(periodTitle(periodAt('month', '2025-12-15'), TODAY)).toBe('December 2025');
	});
});

describe('day and month names', () => {
	it('names a month, with the year when it is not this year', () => {
		expect(monthTitle('2026-12-01', TODAY)).toBe('December');
		expect(monthTitle('2025-12-01', TODAY)).toBe('December 2025');
	});

	it('names a day in full, short, and by its weekday', () => {
		expect(dayTitle('2026-12-24')).toBe('Thursday 24 December 2026');
		expect(dayShort('2026-12-24')).toBe('Thu 24 Dec 2026');
		expect(weekdayShort('2026-12-24')).toBe('Thu');
	});

	it('labels a column by its unit', () => {
		expect(columnLabel('week', '2026-12-24', true)).toBe('Thu');
		expect(columnLabel('month', '2026-12-24', true)).toBe('24');
		expect(columnLabel('year', '2026-06-01', true)).toBe('Jun');
		expect(columnLabel('year', '2026-06-01', false)).toBe('J');
	});
});

describe('row values', () => {
	it('writes climbing in a column of its own', () => {
		expect(formatUp(null)).toBe('--');
		expect(formatUp(575)).toBe('575 m');
		expect(formatUp(1234.6)).toBe('1,235 m');
	});

	it('writes a run as pace and any other sport as km/h', () => {
		expect(formatSpeed('ride', null)).toBe('--');
		expect(formatSpeed('ride', 0)).toBe('--');
		expect(formatSpeed('ride', 25)).toBe('25.0 km/h');
		expect(formatSpeed('run', 10)).toBe('6:00 /km');
	});

	it('shows the distance, else the time', () => {
		expect(mainValue(70.6, 45)).toBe('70.6 km');
		expect(mainValue(null, 45)).toBe('45 min');
		expect(mainValue(null, null)).toBe('--');
	});

	it('drops the units inside a block', () => {
		expect(blockValue(70.6, 45)).toBe('70.6');
		expect(blockValue(null, 65)).toBe('1:05');
	});
});

describe('blockButtonName', () => {
	it('names a day in a week with its full date and time', () => {
		expect(blockButtonName('week', '2026-12-24', '2026-12-24', 147)).toBe(
			'Thursday 24 December, 2 h 27'
		);
		expect(blockButtonName('week', '2026-12-24', '2026-12-24', null)).toBe(
			'Thursday 24 December, --'
		);
	});

	it('names a month day and retains range names for multi-day callers', () => {
		expect(blockButtonName('month', '2026-12-24', '2026-12-24', 147)).toBe(
			'Thursday 24 December, 2 h 27'
		);
		expect(blockButtonName('month', '2026-12-14', '2026-12-20', 417)).toBe(
			'14 to 20 December, 6 h 57'
		);
		// A week spanning two months
		expect(blockButtonName('month', '2026-11-30', '2026-12-06', 120)).toBe('30 Nov to 6 Dec, 2 h');
	});

	it('names a month in a year', () => {
		expect(blockButtonName('year', '2026-06-01', '2026-06-30', 2290)).toBe('June, 38 h 10');
	});
});

describe('summaryParts', () => {
	const totals = (
		activities: number,
		distanceM: { sum: number | null; missing: number },
		elevationGainM: { sum: number | null; missing: number }
	) => ({ activities, distanceM, elevationGainM });

	it('says there are none when the period has no activities', () => {
		expect(summaryParts(totals(0, { sum: null, missing: 0 }, { sum: null, missing: 0 }))).toEqual([
			{ text: 'No activities', label: 'No activities' }
		]);
	});

	it('lists the measured parts and leaves out the unmeasured ones', () => {
		expect(summaryParts(totals(4, { sum: 70600, missing: 0 }, { sum: 575, missing: 0 }))).toEqual([
			{ text: '70.6 km', label: '70.6 km' },
			{ text: '575 m up', label: '575 m up' },
			{ text: '4 activities', label: '4 activities' }
		]);
		expect(summaryParts(totals(4, { sum: null, missing: 4 }, { sum: 575, missing: 0 }))).toEqual([
			{ text: '575 m up', label: '575 m up' },
			{ text: '4 activities', label: '4 activities' }
		]);
	});

	it('marks a part nothing fully measured with + and an "at least" label', () => {
		expect(summaryParts(totals(4, { sum: 70600, missing: 1 }, { sum: null, missing: 0 }))).toEqual([
			{ text: '70.6 km+', label: 'at least 70.6 km' },
			{ text: '4 activities', label: '4 activities' }
		]);
	});
});
