// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import {
	memoryConnectionStore,
	memoryPlannedStore,
	scriptedIntervalsGateway,
	type ConnectionStore,
	type PlannedStore
} from '../../domain/ports';
import { RefreshPlannedWorkouts } from './RefreshPlannedWorkouts';

const connection = { athleteId: 'i1', athleteName: null, connectedAt: 0, keyHint: 'k', credential: { kind: 'apiKey', key: 'k' } as const };
const now = new Date(2026, 11, 17, 12).getTime();
const workout = {
	id: 'e1',
	day: '2026-12-18',
	name: 'VO2',
	type: 'Ride',
	movingSeconds: 3600,
	load: 80,
	externalId: null,
	description: null
};

function setup(
	options: {
		answer?: Parameters<typeof scriptedIntervalsGateway>[0];
		store?: ConnectionStore;
		planned?: PlannedStore;
		riding?: boolean;
	} = {}
) {
	const { gateway, calls } = scriptedIntervalsGateway(options.answer);
	const planned = options.planned ?? memoryPlannedStore();
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('IntervalsPlannedRefreshed', (data) => events.push(data));
	const refresh = RefreshPlannedWorkouts({
		gateway,
		store: options.store ?? memoryConnectionStore(connection),
		planned,
		bus,
		clock: { now: () => now },
		riding: () => options.riding ?? false
	});
	return { refresh, calls, planned, events };
}

it('fetches last week to eight weeks ahead and keeps the copy with its time', async () => {
	const { refresh, calls, planned, events } = setup({ answer: { planned: ok([workout]) } });
	const expected = {
		athleteId: 'i1',
		fetchedAt: now,
		oldest: '2026-12-10',
		newest: '2027-02-11',
		workouts: [workout]
	};
	expect(await refresh()).toEqual(ok(expected));
	expect(calls.planned).toEqual([['2026-12-10', '2027-02-11']]);
	expect(planned.read()).toEqual(ok(expected));
	expect(events).toEqual([{ oldest: '2026-12-10', newest: '2027-02-11', count: 1 }]);
});

it('keeps the previous copy when the fetch or the save fails', async () => {
	const old = { athleteId: 'i1', fetchedAt: 1, oldest: 'a', newest: 'b', workouts: [] };
	const failed = setup({ answer: { planned: err('offline') }, planned: memoryPlannedStore(old) });
	expect(await failed.refresh()).toEqual(err('offline'));
	expect(failed.planned.read()).toEqual(ok(old));
	const full = { ...memoryPlannedStore(), write: () => err('quota') };
	expect(await setup({ planned: full }).refresh()).toEqual(err('quota'));
});

it('sends nothing during a ride or without a link', async () => {
	for (const options of [
		{ riding: true },
		{ store: memoryConnectionStore() },
		{ store: { ...memoryConnectionStore(), read: () => err('blocked') } }
	]) {
		const { refresh, calls } = setup(options);
		expect((await refresh()).ok).toBe(false);
		expect(calls.planned).toEqual([]);
	}
});
