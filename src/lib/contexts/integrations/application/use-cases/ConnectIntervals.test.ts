// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { memoryConnectionStore, scriptedIntervalsGateway } from '../../domain/ports';
import { ConnectIntervals, DisconnectIntervals } from './ConnectIntervals';

function setup(answer?: Parameters<typeof scriptedIntervalsGateway>[0], riding = false) {
	const { gateway, calls } = scriptedIntervalsGateway(answer);
	const store = memoryConnectionStore();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('IntervalsConnected', ({ athleteId }) => events.push(`connected:${athleteId}`));
	bus.on('IntervalsDisconnected', () => events.push('disconnected'));
	const connect = ConnectIntervals({
		gateway,
		store,
		bus,
		clock: fixedClock(5),
		riding: () => riding
	});
	return { connect, disconnect: DisconnectIntervals({ store, bus }), store, calls, events };
}

describe('ConnectIntervals', () => {
	it('stores the key only after Intervals.icu named its athlete, and never returns it', async () => {
		const { connect, store, calls, events } = setup();
		const result = await connect(' secret-key1 ');
		expect(calls.athlete).toEqual(['secret-key1']);
		expect(result).toEqual({
			ok: true,
			value: { athleteId: 'i1', athleteName: 'Athlete', connectedAt: 5, keyHint: 'key1' }
		});
		expect(store.read()).toMatchObject({ ok: true, value: { key: 'secret-key1' } });
		expect(events).toEqual(['connected:i1']);
	});

	it('keeps nothing when the key is refused or malformed', async () => {
		const refused = setup({ athlete: err('Intervals.icu refused the API key.') });
		expect(await refused.connect('bad')).toEqual(err('Intervals.icu refused the API key.'));
		expect(refused.store.read()).toEqual({ ok: true, value: null });
		const blank = setup();
		expect((await blank.connect('  ')).ok).toBe(false);
		expect(blank.calls.athlete).toEqual([]);
	});

	it('reports a storage failure instead of a connection', async () => {
		const { gateway } = scriptedIntervalsGateway();
		const store = { ...memoryConnectionStore(), write: () => err('quota') };
		const connect = ConnectIntervals({
			gateway,
			store,
			bus: new EventBus(),
			clock: fixedClock(0),
			riding: () => false
		});
		expect(await connect('key')).toEqual(err('quota'));
	});

	it('sends nothing during a ride', async () => {
		const { connect, calls } = setup(undefined, true);
		expect((await connect('key')).ok).toBe(false);
		expect(calls.athlete).toEqual([]);
	});
});

describe('DisconnectIntervals', () => {
	it('forgets the key and announces it', async () => {
		const { connect, disconnect, store, events } = setup();
		await connect('key');
		expect(disconnect()).toEqual({ ok: true, value: undefined });
		expect(store.read()).toEqual({ ok: true, value: null });
		expect(events).toEqual(['connected:i1', 'disconnected']);
	});

	it('stays quiet when the key could not be removed', () => {
		const bus = new EventBus();
		let heard = false;
		bus.on('IntervalsDisconnected', () => (heard = true));
		const store = { ...memoryConnectionStore(), clear: () => err('blocked') };
		expect(DisconnectIntervals({ store, bus })()).toEqual(err('blocked'));
		expect(heard).toBe(false);
	});
});
