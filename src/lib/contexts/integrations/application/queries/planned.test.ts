// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryConnectionStore, memoryPlannedStore } from '../../domain/memory';
import { readPlannedWorkouts } from './planned';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
const workout = {
	id: 'e',
	day: '2026-12-18',
	name: 'VO2',
	type: null,
	movingSeconds: null,
	load: null,
	externalId: null,
	description: null
};
const calendar = {
	athleteId: 'i1',
	fetchedAt: 5,
	oldest: '2026-12-10',
	newest: '2027-02-11',
	workouts: [workout]
};

it('shows the connected athlete’s copy for a stretch of days', () => {
	const read = readPlannedWorkouts(memoryConnectionStore(connection), memoryPlannedStore(calendar));
	expect(read('2026-12-15', '2026-12-21')).toEqual(
		ok({ fetchedAt: 5, oldest: '2026-12-10', newest: '2027-02-11', workouts: [workout] })
	);
	expect(read('2026-12-01', '2026-12-07')).toMatchObject(ok({ workouts: [] }));
});

it('hides the coach’s own synced events, which the coaching calendar already draws', () => {
	const own = { ...workout, id: 'own', externalId: 'toomanywatts:plan:p1:session:s1' };
	const foreign = { ...workout, id: 'foreign', externalId: 'someone-elses-event' };
	const read = readPlannedWorkouts(
		memoryConnectionStore(connection),
		memoryPlannedStore({ ...calendar, workouts: [own, foreign, workout] })
	);
	const view = read('2026-12-15', '2026-12-21');
	expect(view.ok && view.value?.workouts.map((row) => row.id)).toEqual(['foreign', 'e']);
});

it('shows nothing without a link, for another athlete or before a fetch', () => {
	const other = memoryPlannedStore({ ...calendar, athleteId: 'i2' });
	expect(readPlannedWorkouts(memoryConnectionStore(connection), other)('a', 'z')).toEqual(ok(null));
	expect(
		readPlannedWorkouts(memoryConnectionStore(), memoryPlannedStore(calendar))('a', 'z')
	).toEqual(ok(null));
	expect(
		readPlannedWorkouts(memoryConnectionStore(connection), memoryPlannedStore())('a', 'z')
	).toEqual(ok(null));
	const blocked = { ...memoryConnectionStore(), read: () => err('blocked') };
	expect(readPlannedWorkouts(blocked, memoryPlannedStore())('a', 'z')).toEqual(err('blocked'));
	const corrupt = { ...memoryPlannedStore(), read: () => err('corrupt') };
	expect(readPlannedWorkouts(memoryConnectionStore(connection), corrupt)('a', 'z')).toEqual(
		err('corrupt')
	);
});
