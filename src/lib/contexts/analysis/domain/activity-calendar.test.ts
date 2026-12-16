// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	addDays,
	addMonths,
	dailyTotals,
	heatLevel,
	heatValue,
	isCalendarDay,
	isoWeek,
	monthWeeks,
	rangeTotals,
	weekDays,
	weekStart,
	yearWeeks,
	type CalendarActivity
} from './activity-calendar';

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const at = (day: string, hour = 9) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
const activity = (over: Partial<CalendarActivity>): CalendarActivity => ({
	id: 'a',
	sport: 'ride',
	recordedAt: at('2026-12-14'),
	durationMinutes: 60,
	tss: 50,
	simulated: false,
	...over
});

describe('calendar arithmetic', () => {
	it('validates days and shifts across months, leap years and DST', () => {
		expect(isCalendarDay('2028-02-29')).toBe(true);
		expect(isCalendarDay('2026-02-29')).toBe(false);
		expect(isCalendarDay('2026-1-01')).toBe(false);
		expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
		expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
		expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
		expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
		expect(addMonths('2028-03-31', -1)).toBe('2028-02-29');
	});

	it('builds Monday-first weeks and ISO week numbers', () => {
		expect(weekStart('2026-12-14')).toBe('2026-12-14');
		expect(weekStart('2026-12-20')).toBe('2026-12-14');
		expect(weekDays('2026-12-17')).toEqual([
			'2026-12-14',
			'2026-12-15',
			'2026-12-16',
			'2026-12-17',
			'2026-12-18',
			'2026-12-19',
			'2026-12-20'
		]);
		expect(isoWeek('2026-01-01')).toBe(1);
		expect(isoWeek('2026-12-31')).toBe(53);
		expect(isoWeek('2027-01-03')).toBe(53);
		expect(isoWeek('2027-01-04')).toBe(1);
	});

	it('covers a month with whole weeks and a year without neighbouring days', () => {
		const february = monthWeeks(2026, 2);
		expect(february).toHaveLength(5);
		expect(february[0][0]).toBe('2026-01-26');
		expect(february.at(-1)?.at(-1)).toBe('2026-03-01');
		const year = yearWeeks(2026);
		expect(year).toHaveLength(53);
		expect(year[0].slice(0, 3)).toEqual([null, null, null]);
		expect(year[0][3]).toBe('2026-01-01');
		expect(year.flat().filter(Boolean)).toHaveLength(365);
		expect(yearWeeks(2028).flat().filter(Boolean)).toHaveLength(366);
	});
});

describe('daily totals and heat levels', () => {
	it('sums measured values per day and counts what was not measured', () => {
		const days = dailyTotals(
			[
				activity({ id: 'a' }),
				activity({ id: 'b', recordedAt: at('2026-12-14', 18), tss: null, durationMinutes: 30 }),
				activity({ id: 'c', recordedAt: at('2026-12-15'), tss: null, durationMinutes: null }),
				activity({ id: 'sim', simulated: true }),
				activity({ id: 'undated', recordedAt: null })
			],
			utcDay
		);
		expect([...days.keys()]).toEqual(['2026-12-14', '2026-12-15']);
		expect(days.get('2026-12-14')).toEqual({
			day: '2026-12-14',
			activities: 2,
			minutes: 90,
			minutesMissing: 0,
			tss: 50,
			tssMissing: 1
		});
		expect(days.get('2026-12-15')).toMatchObject({ tss: null, minutes: null, tssMissing: 1 });
		expect(rangeTotals(days, '2026-12-14', '2026-12-20')).toEqual({
			activities: 3,
			minutes: 90,
			minutesMissing: 1,
			tss: 50,
			tssMissing: 2
		});
		expect(rangeTotals(days, '2027-01-01', '2027-01-31')).toMatchObject({
			activities: 0,
			tss: null,
			minutes: null
		});
	});

	it('uses the day function it is given rather than UTC', () => {
		const late = Date.parse('2026-12-14T23:30:00Z');
		const brussels = (time: number) => utcDay(time + 3_600_000);
		expect([...dailyTotals([activity({ recordedAt: late })], brussels).keys()]).toEqual([
			'2026-12-15'
		]);
	});

	it('shades by fixed bounds and keeps unmeasured days distinct from rest days', () => {
		const day = (tss: number | null, minutes: number | null, activities = 1) => ({
			activities,
			tss,
			minutes,
			tssMissing: 0,
			minutesMissing: 0
		});
		expect(heatLevel(undefined, 'load')).toBe(0);
		expect(heatLevel(day(null, 45), 'load')).toBe('unknown');
		expect(heatValue(day(null, 45), 'load')).toBeNull();
		expect(heatLevel(day(49, 29), 'load')).toBe(1);
		expect(heatLevel(day(50, 30), 'load')).toBe(2);
		expect(heatLevel(day(149, 89), 'time')).toBe(3);
		expect(heatLevel(day(150, 90), 'load')).toBe(4);
		expect(heatLevel(day(null, null, 1), 'count')).toBe(1);
		expect(heatLevel(day(null, null, 4), 'count')).toBe(4);
	});
});

it('counts consecutive active weeks, letting the current week still come', async () => {
	const { weekStreak } = await import('./activity-calendar');
	// Wednesday 2026-12-16; weeks start 12-14, 12-07, 11-30, 11-23.
	expect(weekStreak(['2026-12-15', '2026-12-08', '2026-12-01'], '2026-12-16')).toBe(3);
	expect(weekStreak(['2026-12-08', '2026-12-01'], '2026-12-16')).toBe(2);
	expect(weekStreak(['2026-12-15', '2026-12-01'], '2026-12-16')).toBe(1);
	expect(weekStreak(['2026-11-24'], '2026-12-16')).toBe(0);
	expect(weekStreak([], '2026-12-16')).toBe(0);
});
