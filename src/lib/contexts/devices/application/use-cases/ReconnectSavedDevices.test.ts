// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { Protocol, SavedDevice } from '../../domain/model';
import { type DeviceGateway } from '../../domain/ports';
import { manualClock, memoryRegistry } from '../../domain/memory';
import { connectionBoard } from '../../domain/services/connection-board';
import { devicesToReconnect, ReconnectSavedDevices } from './ReconnectSavedDevices';

const saved = (id: string, protocol: Protocol, lastConnectedAt: number): SavedDevice => ({
	id: id as ID,
	name: `Device ${id}`,
	kind: protocol === 'hrs' ? 'hr' : 'trainer',
	protocols: [protocol],
	protocol,
	lastConnectedAt
});

/** A gateway that opens only the IDs the browser still permits, as Web Bluetooth does. */
function permittedGateway(protocol: Protocol, permitted: readonly string[]) {
	const opened: string[] = [];
	const refuse = async () => err('Not supported.');
	const gateway = {
		protocol,
		async *scan() {},
		async connect(id: ID) {
			if (!permitted.includes(id)) return err('Pick the device again: the browser forgot it.');
			opened.push(id);
			return ok({
				device: { id, name: `Device ${id}`, kind: 'hr', protocols: [protocol] },
				protocol,
				capabilities: {}
			});
		},
		async disconnect() {},
		onSample: () => () => {},
		onDisconnect: () => () => {},
		setErgTarget: refuse,
		setResistance: refuse,
		setSlope: refuse,
		setSpeedTarget: refuse,
		setIncline: refuse,
		capabilitiesFor: () => ({}),
		getCapabilities: () => ({})
	} as unknown as DeviceGateway;
	return { gateway, opened };
}

function fixture(devices: SavedDevice[], gateways: DeviceGateway[]) {
	const clock = manualClock(5_000);
	const board = connectionBoard(clock);
	const registry = memoryRegistry(devices);
	const lookup = (p: Protocol) => gateways.find((g) => g.protocol === p);
	const deps = { gateways: lookup, board, bus: new EventBus(), clock, registry };
	return { board, registry, deps };
}

it('picks the newest device per protocol, once per device, never the simulator', () => {
	const picked = devicesToReconnect([
		saved('old-strap', 'hrs', 1),
		saved('new-strap', 'hrs', 3),
		saved('kickr', 'ftms', 2),
		saved('kickr', 'cps', 4),
		saved('simulator', 'simulator', 9)
	]);
	expect(picked.map((d) => `${d.protocol}:${d.id}`)).toEqual(['cps:kickr', 'hrs:new-strap']);
});

it('reconnects permitted devices without a picker and remembers the new time', async () => {
	const hrs = permittedGateway('hrs', ['strap']);
	const ftms = permittedGateway('ftms', ['kickr']);
	const { board, registry, deps } = fixture(
		[saved('strap', 'hrs', 1), saved('kickr', 'ftms', 2)],
		[hrs.gateway, ftms.gateway]
	);
	const result = await ReconnectSavedDevices(deps)();
	expect(result).toEqual({ ok: true, value: { connected: ['ftms', 'hrs'], failed: [] } });
	expect(board.get('hrs')?.state).toBe('connected');
	expect((await registry.list()).every((d) => d.lastConnectedAt === 5_000)).toBe(true);
});

it('reports a device the browser no longer permits and skips unavailable transports', async () => {
	const hrs = permittedGateway('hrs', []);
	const { board, deps } = fixture(
		[saved('strap', 'hrs', 1), saved('pod', 'rscs', 2)],
		[hrs.gateway]
	);
	const result = await ReconnectSavedDevices(deps)();
	expect(result).toEqual({
		ok: true,
		value: {
			connected: [],
			failed: [
				{
					protocol: 'hrs',
					name: 'Device strap',
					error: 'Pick the device again: the browser forgot it.'
				}
			]
		}
	});
	expect(board.get('hrs')?.state).toBe('disconnected');
	expect(board.get('rscs')).toBeUndefined();
});

it('leaves a live link alone', async () => {
	const hrs = permittedGateway('hrs', ['strap', 'other']);
	const { deps } = fixture([saved('strap', 'hrs', 1)], [hrs.gateway]);
	expect((await ReconnectSavedDevices(deps)()).ok).toBe(true);
	expect((await ReconnectSavedDevices(deps)()).ok).toBe(true);
	expect(hrs.opened).toEqual(['strap']);
});
