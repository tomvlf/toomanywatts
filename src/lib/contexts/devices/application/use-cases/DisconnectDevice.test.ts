// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { fixture } from './ConnectDevice.test';
import { ConnectDevice } from './ConnectDevice';
import { DisconnectDevice } from './DisconnectDevice';
it('disconnects on request and stops the sample stream', async () => {
	const { clock, sim, board, deps, events } = fixture();
	expect(await DisconnectDevice(deps)('simulator')).toEqual({
		ok: false,
		error: 'No device is connected.'
	});
	await ConnectDevice(deps)('simulator', 'simulator');
	expect(await DisconnectDevice(deps)('simulator')).toEqual({ ok: true, value: undefined });
	await clock.advance(5000);
	expect(sim.connected).toBe(false);
	expect(board.get('simulator')).toMatchObject({ state: 'disconnected', sample: null });
	expect(events.at(-1)).toBe('DeviceDisconnected:user');
});
