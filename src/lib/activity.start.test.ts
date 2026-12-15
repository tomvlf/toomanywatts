// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { deleteDB } from 'idb';
import { bus } from './composition';
import { beginActivity } from './activity';

// A simulator that cannot connect, the only startup failure after the ride hold.
vi.mock('./contexts/devices/domain/ports', async (load) => {
	const actual = await load<typeof import('./contexts/devices/domain/ports')>();
	return {
		...actual,
		SimulatedTrainerGateway: (options: Parameters<typeof actual.SimulatedTrainerGateway>[0]) => {
			const gateway = actual.SimulatedTrainerGateway(options);
			gateway.failConnects(1, 'Simulated trainer is out of range.');
			return gateway;
		}
	};
});

afterEach(async () => deleteDB('tmw'));

it('releases the background-analysis hold when the cockpit cannot start', async () => {
	const held: string[] = [];
	const released: string[] = [];
	const stops = [
		bus.on('RideStarted', ({ id }) => held.push(id)),
		bus.on('RideEnded', ({ id }) => released.push(id))
	];
	const noop = () => {};
	const result = await beginActivity('ride', 'indoor', true, {}, noop, noop, noop);
	stops.forEach((stop) => stop());
	expect(result).toEqual({ ok: false, error: 'Simulated trainer is out of range.' });
	expect(held).toHaveLength(1);
	expect(released).toEqual(held);
});
