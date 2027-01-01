// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import { type ConnectionStore, type PlannedStore } from '../../domain/ports';
import {
	memoryConnectionStore,
	memoryPlannedStore,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { RefreshPlannedWorkouts } from './RefreshPlannedWorkouts';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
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

it('reuses a fresh copy in the background and fetches when forced, stale or another athlete', async () => {
	const workout2 = { ...workout, id: 'e2' };
	const fresh = {
		athleteId: 'i1',
		fetchedAt: now - 1000,
		oldest: '2026-12-10',
		newest: '2027-02-11',
		workouts: [workout]
	};
	// Background run with a fresh copy: no request, the copy is returned as it is.
	const background = setup({
		planned: memoryPlannedStore(fresh),
		answer: { planned: ok([workout2]) }
	});
	expect(await background.refresh()).toEqual(ok(fresh));
	expect(background.calls.planned).toEqual([]);
	// The athlete's own Refresh forces a fetch.
	expect((await background.refresh({ force: true })).ok).toBe(true);
	expect(background.calls.planned).toHaveLength(1);
	// A stale copy is fetched again in the background.
	const stale = setup({
		planned: memoryPlannedStore({ ...fresh, fetchedAt: now - 7 * 3_600_000 }),
		answer: { planned: ok([workout2]) }
	});
	expect((await stale.refresh()).ok).toBe(true);
	expect(stale.calls.planned).toHaveLength(1);
	// A copy belonging to another athlete never suppresses the fetch.
	const other = setup({
		planned: memoryPlannedStore({ ...fresh, athleteId: 'i2' }),
		answer: { planned: ok([workout2]) }
	});
	expect((await other.refresh()).ok).toBe(true);
	expect(other.calls.planned).toHaveLength(1);
});
