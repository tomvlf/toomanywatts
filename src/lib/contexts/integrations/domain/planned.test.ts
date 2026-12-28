// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { plannedBetween, plannedRange, type PlannedCalendar } from './planned';

const workout = (id: string, day: string, name: string) => ({
	id,
	day,
	name,
	type: 'Ride',
	movingSeconds: 3600,
	load: 60,
	externalId: null,
	description: null
});

it('fetches last week and the next eight weeks', () => {
	expect(plannedRange('2026-12-17')).toEqual({ oldest: '2026-12-10', newest: '2027-02-11' });
});

it('lists a stretch of days by day, then name', () => {
	const calendar: PlannedCalendar = {
		athleteId: 'i1',
		fetchedAt: 0,
		oldest: '2026-12-01',
		newest: '2026-12-31',
		workouts: [
			workout('3', '2026-12-09', 'Z2'),
			workout('2', '2026-12-08', 'VO2'),
			workout('1', '2026-12-08', 'Openers'),
			workout('4', '2026-12-20', 'Long')
		]
	};
	expect(plannedBetween(calendar, '2026-12-08', '2026-12-14').map((row) => row.id)).toEqual([
		'1',
		'2',
		'3'
	]);
});
