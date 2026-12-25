// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	buttonSpans,
	columnsOf,
	hereSpan,
	itemAt,
	layoutBlocks,
	monthBoxes,
	offsetOf,
	periodAt,
	railDay,
	railIndex,
	railMarks,
	railMonths,
	rangeOf,
	stepPeriod,
	zoomIn,
	type PeriodItem
} from './activity-periods';

let made = 0;
const item = (day: string, minutes: number | null = 60, more: Partial<PeriodItem> = {}) => ({
	id: `i${made++}`,
	sport: 'ride',
	day,
	minutes,
	simulated: false,
	...more
});
const TODAY = '2026-12-24';
const PHONE = { heading: 48, row: 60 };

describe('periods', () => {
	it('gives the week, month and year around a day, across year ends and leap years', () => {
		expect(periodAt('week', '2027-01-01')).toEqual({
			unit: 'week',
			from: '2026-12-28',
			to: '2027-01-03'
		});
		expect(periodAt('month', '2024-02-10').to).toBe('2024-02-29');
		expect(periodAt('year', TODAY)).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
	});
	it('steps to the neighbour, never skipping a short month', () => {
		expect(stepPeriod(periodAt('month', '2026-03-31'), -1).from).toBe('2026-02-01');
		expect(stepPeriod(periodAt('month', '2026-01-31'), 1).to).toBe('2026-02-28');
		expect(stepPeriod(periodAt('week', '2027-01-01'), -1).from).toBe('2026-12-21');
	});
	it('has 7 days, the days of the month, or 12 months', () => {
		expect(columnsOf(periodAt('week', TODAY))).toHaveLength(7);
		expect(columnsOf(periodAt('month', '2024-02-10'))).toHaveLength(29);
		expect(columnsOf(periodAt('year', TODAY)).at(-1)).toMatchObject({
			from: '2026-12-01',
			to: '2026-12-31'
		});
	});
	it('gives a month one button per week and joins a lone day at either end', () => {
		// November 2026 starts on a Sunday and ends on a Monday.
		expect(buttonSpans(periodAt('month', '2026-11-10'))).toEqual([
			{ start: 0, count: 8 },
			{ start: 8, count: 7 },
			{ start: 15, count: 7 },
			{ start: 22, count: 8 }
		]);
		for (let m = 0; m < 48; m++) {
			const period = periodAt(
				'month',
				`${2024 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`
			);
			const spans = buttonSpans(period);
			expect(spans.reduce((sum, span) => sum + span.count, 0)).toBe(columnsOf(period).length);
			expect(Math.min(...spans.map((span) => span.count))).toBeGreaterThan(1);
		}
	});
});

describe('blocks', () => {
	const week = periodAt('week', TODAY);
	it('stands the first activity of a day at the bottom and gives length to time', () => {
		const items = [item('2026-12-22', 50), item('2026-12-22', 100)]; // newest first
		const [first, second] = layoutBlocks(items, week);
		expect(first.id).toBe(items[1].id);
		expect(first.bottom).toBe(0);
		expect(second.bottom).toBeCloseTo(first.height);
		expect(first.height / second.height).toBeCloseTo(2);
		expect(first.left).toBeCloseTo(1 / 7 + (1 / 7) * 0.06);
	});
	it('does not let one short ride fill the stage, nor a long one leave it', () => {
		expect(layoutBlocks([item('2026-12-22', 30)], week)[0].height).toBeCloseTo((30 / 150) * 0.97);
		expect(layoutBlocks([item('2026-12-22', 600)], week)[0].height).toBeCloseTo(0.97);
	});
	it('draws no simulation, and an activity without time as unmeasured', () => {
		const blocks = layoutBlocks(
			[item('2026-12-22', 30, { simulated: true }), item('2026-12-21', null)],
			week
		);
		expect(blocks).toHaveLength(1);
		expect(blocks[0]).toMatchObject({ height: 0, unmeasured: true });
	});
	it('puts a year in months', () => {
		const [block] = layoutBlocks([item('2026-06-30')], periodAt('year', TODAY));
		expect(block.left).toBeCloseTo(5 / 12 + (1 / 12) * 0.1);
	});
});

describe('the list', () => {
	const items = ['2026-12-20', '2026-12-02', '2026-10-05', '2026-10-01'].map((day) => item(day));
	const boxes = monthBoxes(items, PHONE);
	it('has a box per month with activities, one under the other', () => {
		expect(boxes).toEqual([
			{ month: '2026-12-01', top: 0, height: 168, first: 0, count: 2 },
			{ month: '2026-10-01', top: 168, height: 168, first: 2, count: 2 }
		]);
	});
	it('finds the row at a place, a heading counting for the row below it', () => {
		const at = (y: number) => itemAt(boxes, PHONE, y);
		expect([0, 47, 48, 107, 108, 167, 168, 230, 290, 9999].map(at)).toEqual([
			0, 0, 0, 0, 1, 1, 2, 2, 3, 3
		]);
		expect(itemAt([], PHONE, 0)).toBe(-1);
	});
	it('scrolls to the newest activity on or before a day', () => {
		const to = (day: string) => offsetOf(boxes, PHONE, items, day);
		expect(to(TODAY)).toBe(0);
		expect(to('2026-12-19')).toBe(108);
		expect(to('2026-11-30')).toBe(168); // an empty month: the one before it, with its heading
		expect(to('2020-01-01')).toBe(276);
	});
	it('slices the items of a span out of a newest-first list', () => {
		const days = ['2026-12-24', '2026-12-23', '2026-12-22', '2026-12-10', '2026-11-15'].map((day) =>
			item(day)
		);
		expect(rangeOf(days, { from: '2026-12-21', to: '2026-12-27' })).toEqual([0, 3]);
		expect(rangeOf(days, { from: '2026-12-01', to: '2026-12-31' })).toEqual([0, 4]);
		expect(rangeOf(days, { from: '2026-11-01', to: '2026-11-30' })).toEqual([4, 5]);
		// A day on the span's first or last day belongs to it.
		expect(rangeOf(days, { from: '2026-12-22', to: '2026-12-22' })).toEqual([2, 3]);
		// A span without items slices nothing, on either side of the list.
		expect(rangeOf(days, { from: '2026-01-01', to: '2026-01-31' })).toEqual([5, 5]);
		expect(rangeOf(days, { from: '2027-01-01', to: '2027-01-31' })).toEqual([0, 0]);
	});
});

describe('the rail', () => {
	it('leaves out years without any activity, so one wrong date costs one year', () => {
		const months = railMonths([item('2026-11-02'), item('1989-12-31')], TODAY);
		expect(months).toHaveLength(13);
		expect(months.slice(-2)).toEqual(['2026-01-01', '1989-12-01']);
		expect(railMonths([], TODAY)).toEqual(['2026-12-01']);
	});
	it('shows a tick per month where there is room, and fewer years and ticks where not', () => {
		const years = (count: number) =>
			railMonths(
				Array.from({ length: count }, (_, index) => item(`${2026 - index}-01-05`)),
				TODAY
			);
		const minutes = new Map([['2026-06-01', 600]]);
		const three = railMarks(years(3), minutes, 330);
		expect(three.filter((mark) => mark.year).map((mark) => mark.year)).toEqual([
			'2026',
			'2025',
			'2024'
		]);
		expect(three.find((mark) => mark.length === 1)?.start).toBe(6);
		expect(Math.max(...three.map((mark) => mark.count))).toBe(1);
		for (const [count, height] of [
			[3, 200],
			[10, 330],
			[15, 180],
			[30, 330],
			[30, 180]
		]) {
			const marks = railMarks(years(count), minutes, height);
			const labels = marks.filter((mark) => mark.year);
			for (let i = 1; i < labels.length; i++)
				expect((labels[i].at - labels[i - 1].at) * height).toBeGreaterThanOrEqual(18);
			const ticks = marks.filter((mark) => !mark.year);
			for (let i = 1; i < ticks.length; i++)
				expect((ticks[i].at - ticks[i - 1].at) * height).toBeGreaterThanOrEqual(4.9);
		}
	});
	it('maps a pointer to a month and stays inside', () => {
		expect([-5, 0, 99, 100, 500].map((y) => railIndex(y, 100, 10))).toEqual([0, 0, 9, 9, 9]);
	});
	it('goes to the last whole week of a month while weeks are shown', () => {
		expect(railDay('2026-10-01', 'week', TODAY)).toBe('2026-10-25');
		expect(railDay('2026-05-01', 'week', TODAY)).toBe('2026-05-31'); // ends on a Sunday
		expect(railDay('2026-10-01', 'month', TODAY)).toBe('2026-10-31');
		expect(railDay('2026-12-01', 'week', TODAY)).toBe(TODAY);
	});
});

describe('where you are', () => {
	it('marks the days on screen inside the period, or nothing', () => {
		const week = periodAt('week', TODAY);
		expect(hereSpan(week, '2026-12-22', '2026-12-23')).toEqual({ left: 1 / 7, width: 2 / 7 });
		expect(hereSpan(week, '2026-11-01', '2027-01-01')).toEqual({ left: 0, width: 1 });
		expect(hereSpan(week, '2026-11-01', '2026-11-05')).toBeNull();
	});
	it('goes one level closer, and to today inside the current month or week', () => {
		const year = { unit: 'year', day: TODAY, hold: false } as const;
		expect(zoomIn(year, { from: '2026-06-01', to: '2026-06-30' }, TODAY)).toEqual({
			unit: 'month',
			day: '2026-06-30',
			hold: true
		});
		expect(zoomIn(year, { from: '2026-12-01', to: '2026-12-31' }, TODAY)?.day).toBe(TODAY);
		const month = { unit: 'month', day: '2026-06-30', hold: true } as const;
		expect(zoomIn(month, { from: '2026-06-10', to: '2026-06-10' }, TODAY)).toMatchObject({
			unit: 'week',
			day: '2026-06-14'
		});
		expect(zoomIn({ ...month, unit: 'week' }, { from: TODAY, to: TODAY }, TODAY)).toBeNull();
	});
});
