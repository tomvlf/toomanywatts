// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { DoneActivity } from '../model';
import { addDays } from './dates';
import { suggestAvailability } from './availability-suggestion';

// Today is Wednesday 2026-12-16; the eight full weeks run Monday 19 October to Sunday 13 December.
const today = '2026-12-16';
const firstMonday = '2026-10-19';
let n = 0;
const done = (
	week: number,
	dayOfWeek: number,
	minutes: number | null,
	over: Partial<DoneActivity> = {}
): DoneActivity => ({
	id: `a${n++}`,
	sport: 'ride',
	day: addDays(firstMonday, week * 7 + dayOfWeek),
	durationMinutes: minutes,
	tss: null,
	simulated: false,
	name: null,
	...over
});

it('turns on weekdays trained in three of eight weeks, at the 75th percentile rounded up to 15', () => {
	const activities = [
		// Tuesday (weekday 2) in four weeks: 40, 50, 60, 95 -> nearest-rank p75 = 60.
		done(0, 1, 40),
		done(1, 1, 50),
		done(2, 1, 60),
		done(3, 1, 95),
		// Saturday (6): runs twice, a ride once; two activities on one day add up.
		done(1, 5, 60, { sport: 'run' }),
		done(4, 5, 70, { sport: 'run' }),
		done(5, 5, 30),
		done(5, 5, 31),
		// Thursday (4) only twice: off.
		done(6, 3, 45),
		done(7, 3, 45),
		// Ignored: simulated, unknown duration, this week, before the window.
		done(2, 3, 45, { simulated: true }),
		done(3, 3, null),
		{ ...done(0, 3, 45), day: '2026-12-15' },
		{ ...done(0, 3, 45), day: '2026-10-18' }
	];
	expect(suggestAvailability(activities, today, ['ride', 'run'])).toEqual([
		{ weekday: 2, minutes: 60, sport: 'ride' },
		{ weekday: 6, minutes: 75, sport: 'run' }
	]);
});

it('suggests nothing with fewer than four weeks of history or no plannable sport', () => {
	const three = [done(0, 1, 60), done(1, 1, 60), done(2, 1, 60)];
	expect(suggestAvailability(three, today, ['ride'])).toEqual([]);
	expect(suggestAvailability([...three, done(3, 1, 60)], today, [])).toEqual([]);
	// A day whose activities are all of an unplannable sport takes the first plannable one.
	const swims = [0, 1, 2, 3].map((week) => done(week, 2, 30, { sport: 'curling' as never }));
	expect(suggestAvailability(swims, today, ['ride', 'run'])).toEqual([
		{ weekday: 3, minutes: 30, sport: 'ride' }
	]);
});
