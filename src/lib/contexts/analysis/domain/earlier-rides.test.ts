// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { earlierRides } from './activity-detail';

const ride = (id: string, recordedAt: number | null, extra = {}) => ({
	id,
	recordedAt,
	durationMinutes: 60,
	tss: 50,
	...extra
});

it('lists earlier rides of the same workout, newest first, real with real only', () => {
	const now = ride('now', 100);
	const rows = earlierRides(
		[
			now,
			ride('a', 50, { durationMinutes: null, tss: null }),
			ride('b', 90),
			ride('later', 120),
			ride('other-workout', 95),
			ride('sim', 80, { simulated: true }),
			ride('undated', null)
		],
		now,
		['a', 'b', 'later', 'sim', 'undated', 'now', 'deleted']
	);
	expect(rows).toEqual([
		{ id: 'b', recordedAt: 90, activeSeconds: 3600, tss: 50 },
		{ id: 'a', recordedAt: 50, activeSeconds: null, tss: null }
	]);
});

it('compares a simulated ride with simulated ones, caps the list, and needs a date', () => {
	const sim = ride('now', 100, { simulated: true });
	const all = [
		sim,
		ride('real', 90),
		...[1, 2, 3].map((n) => ride(`s${n}`, n, { simulated: true }))
	];
	expect(earlierRides(all, sim, ['real', 's1', 's2', 's3'], 2).map((r) => r.id)).toEqual([
		's3',
		's2'
	]);
	expect(earlierRides(all, ride('now', null), ['real'])).toEqual([]);
});
