// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { WEEK } from './weekdays';

it('lists the week from Monday, with Sunday last and indexed zero', () => {
	expect(WEEK.map((day) => day.label)).toEqual([
		'Monday',
		'Tuesday',
		'Wednesday',
		'Thursday',
		'Friday',
		'Saturday',
		'Sunday'
	]);
	expect(WEEK.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
});
