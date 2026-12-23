// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { addMonths, monthGrid, moveDay } from './month-grid';

it('lays a month out in whole weeks from Monday', () => {
	const february = monthGrid('2027-02');
	// 1 February 2027 is a Monday and the month is four weeks long.
	expect(february).toHaveLength(4);
	expect(february[0]![0]).toBe('2027-02-01');
	const may = monthGrid('2027-05');
	expect(may).toHaveLength(6);
	expect(may[0]).toEqual([null, null, null, null, null, '2027-05-01', '2027-05-02']);
	expect(may[5]).toEqual(['2027-05-31', null, null, null, null, null, null]);
	for (const week of may) expect(week).toHaveLength(7);
});

it('keeps the day of the month where the other month has it', () => {
	expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
	expect(addMonths('2027-12-15', 1)).toBe('2028-01-15');
	expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
	expect(addMonths('2028-03-31', -1)).toBe('2028-02-29');
});

it('moves with the arrow, Home, End and Page keys, across months', () => {
	const day = '2027-03-31';
	expect(moveDay(day, 'ArrowRight')).toBe('2027-04-01');
	expect(moveDay(day, 'ArrowLeft')).toBe('2027-03-30');
	expect(moveDay(day, 'ArrowUp')).toBe('2027-03-24');
	expect(moveDay(day, 'ArrowDown')).toBe('2027-04-07');
	// 31 March 2027 is a Wednesday.
	expect(moveDay(day, 'Home')).toBe('2027-03-29');
	expect(moveDay(day, 'End')).toBe('2027-04-04');
	expect(moveDay(day, 'PageDown')).toBe('2027-04-30');
	expect(moveDay(day, 'PageUp')).toBe('2027-02-28');
	expect(moveDay(day, 'Enter')).toBeNull();
});
