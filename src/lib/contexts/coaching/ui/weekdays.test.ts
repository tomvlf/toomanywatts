// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { WEEK, weekDays } from './weekdays';

it('lists the week from Monday, with Sunday last and indexed zero', () => {
	expect(WEEK.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
});

it('names the days in the active locale, English by default', () => {
	expect(weekDays().map((day) => day.label)).toEqual([
		'Monday',
		'Tuesday',
		'Wednesday',
		'Thursday',
		'Friday',
		'Saturday',
		'Sunday'
	]);
	expect(weekDays().map((day) => day.short)).toEqual([
		'Mon',
		'Tue',
		'Wed',
		'Thu',
		'Fri',
		'Sat',
		'Sun'
	]);
});
