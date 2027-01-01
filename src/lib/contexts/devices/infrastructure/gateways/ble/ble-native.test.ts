// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../domain/ports';
import type { SensorSample } from '../../../domain/model';
import { GATT } from '../../acl/gatt-sensors';
import { HeartRateGateway } from './gatt-sensors';
import { nativeBluetooth } from './ble-native';
import {
	bleTransportPlugin,
	type BleTransportNotification,
	type BleTransportPlugin
} from './ble-transport';
import { notify, uuid, type BleDevice } from './web-bluetooth';

/** A scripted BleTransport plugin recording its calls and emitting raw GATT events. */
function fakePlugin(
	overrides: Partial<BleTransportPlugin> = {},
	gatt: { uuid: string; characteristics: string[] }[] = []
) {
	const notifications = new Set<(event: BleTransportNotification) => void>();
	const disconnections = new Set<(event: { id: string }) => void>();
	const calls = {
		connect: [] as string[],
		disconnect: [] as string[],
		write: [] as { bytes: number[]; withResponse: boolean }[],
		discover: 0,
		read: 0,
		startNotifications: 0
	};
	const plugin: BleTransportPlugin = {
		isSupported: async () => ({ supported: true }),
		requestPermissions: async () => ({ granted: true }),
		pickDevice: async () => ({
			ok: true,
			value: { id: 'AA:BB:CC:DD:EE:FF', name: 'Strap' }
		}),
		listDevices: async () => ({ devices: [] }),
		connect: async ({ id }) => {
			calls.connect.push(id);
			return { ok: true, value: undefined };
		},
		disconnect: async ({ id }) => {
			calls.disconnect.push(id);
		},
		discover: async () => {
			calls.discover++;
			return { ok: true, value: { services: gatt } };
		},
		read: async () => {
			calls.read++;
			return { ok: true, value: { bytes: [1, 2, 3] } };
		},
		write: async ({ bytes, withResponse }) => {
			calls.write.push({ bytes, withResponse });
			return { ok: true, value: undefined };
		},
		startNotifications: async () => {
			calls.startNotifications++;
			return { ok: true, value: undefined };
		},
		stopNotifications: async () => ({ ok: true, value: undefined }),
		addListener: (async (event: 'notification' | 'disconnect', listener: never) => {
			(event === 'notification' ? notifications : disconnections).add(listener);
			return {
				remove: () => void (event === 'notification' ? notifications : disconnections).delete(listener)
			};
		}) as BleTransportPlugin['addListener'],
		...overrides
	};
	return {
		plugin,
		calls,
		emitNotification: (event: BleTransportNotification) =>
			notifications.forEach((listener) => listener(event)),
		emitDisconnect: (id: string) => disconnections.forEach((listener) => listener({ id }))
	};
}

/** Pick the fake device through the adapter, like the device picker does. */
async function pick(fake: ReturnType<typeof fakePlugin>): Promise<BleDevice> {
	const api = nativeBluetooth(fake.plugin)();
	return api.requestDevice({ filters: [] });
}

describe('bleTransportPlugin injection', () => {
	it('is absent in a plain browser and reads the injected plugin natively', () => {
		expect(bleTransportPlugin({})).toBeUndefined();
		const plugin = fakePlugin().plugin;
		expect(
			bleTransportPlugin({ Capacitor: { Plugins: { BleTransport: plugin } } })
		).toBe(plugin);
	});
});

describe('native Bluetooth adapter', () => {
	it('picked devices expose id, name and a GATT server after permission', async () => {
		const fake = fakePlugin();
		const device = await pick(fake);
		expect(device).toMatchObject({ id: 'AA:BB:CC:DD:EE:FF', name: 'Strap' });
		expect(device.gatt?.connected).toBe(false);
	});

	it('reports an absent adapter honestly', async () => {
		const fake = fakePlugin({ isSupported: async () => ({ supported: false }) });
		await expect(pick(fake)).rejects.toThrow('Bluetooth is unavailable on this device.');
	});

	it('reports a denied permission instead of picking', async () => {
		const fake = fakePlugin({ requestPermissions: async () => ({ granted: false }) });
		await expect(pick(fake)).rejects.toThrow('Bluetooth permission was denied.');
	});

	it('maps a picker cancellation onto a rejection like the browser chooser', async () => {
		const fake = fakePlugin({
			pickDevice: async () => ({
				ok: false as const,
				error: { reason: 'cancelled' as const, message: 'Selection cancelled.' }
			})
		});
		await expect(pick(fake)).rejects.toThrow('Selection cancelled.');
	});

	it('lists known devices without a picker and keeps their identity stable', async () => {
		const fake = fakePlugin({
			listDevices: async () => ({
				devices: [{ id: '11:22', name: 'Bonded trainer' }]
			})
		});
		const api = nativeBluetooth(fake.plugin)();
		const first = await api.getDevices!();
		const second = await api.getDevices!();
		expect(first).toHaveLength(1);
		expect(first[0]).toMatchObject({ id: '11:22', name: 'Bonded trainer' });
		expect(second[0]).toBe(first[0]);
	});

	it('connects, discovers services once per link and expands SIG aliases', async () => {
		const service = uuid(GATT.heartRate.service);
		const fake = fakePlugin(
			{},
			[{ uuid: service, characteristics: [uuid(GATT.heartRate.measurement)] }]
		);
		const device = await pick(fake);
		const server = await device.gatt!.connect();
		expect(server.connected).toBe(true);
		expect(fake.calls.connect).toEqual(['AA:BB:CC:DD:EE:FF']);
		const found = await server.getPrimaryService(service);
		expect(await found.getCharacteristic(uuid(GATT.heartRate.measurement))).toBeDefined();
		await server.getPrimaryService(service);
		expect(fake.calls.discover).toBe(1);
	});

	it('rejects unknown services and characteristics like the web API', async () => {
		const service = uuid(GATT.heartRate.service);
		const fake = fakePlugin();
		const device = await pick(fake);
		const server = await device.gatt!.connect();
		await expect(server.getPrimaryService(service)).rejects.toThrow('not found');
		const other = fakePlugin({}, [{ uuid: service, characteristics: [] }]);
		const otherDevice = await pick(other);
		const otherServer = await otherDevice.gatt!.connect();
		const found = await otherServer.getPrimaryService(service);
		await expect(found.getCharacteristic(uuid(GATT.heartRate.measurement))).rejects.toThrow(
			'not found'
		);
	});

	it('reads and writes raw bytes with the requested confirmation mode', async () => {
		const service = uuid(GATT.heartRate.service);
		const measurement = uuid(GATT.heartRate.measurement);
		const fake = fakePlugin({}, [{ uuid: service, characteristics: [measurement] }]);
		const device = await pick(fake);
		const server = await device.gatt!.connect();
		const characteristic = await (
			await server.getPrimaryService(service)
		).getCharacteristic(measurement);
		const view = await characteristic.readValue();
		expect([...new Uint8Array(view.buffer)]).toEqual([1, 2, 3]);
		expect(characteristic.value).toBe(view);
		await characteristic.writeValue(new Uint8Array([4, 5]));
		await characteristic.writeValueWithResponse!(new Uint8Array([6]));
		expect(fake.calls.write).toEqual([
			{ bytes: [4, 5], withResponse: false },
			{ bytes: [6], withResponse: true }
		]);
	});

	it('delivers plugin notifications through the shared web notify helper', async () => {
		const service = uuid(GATT.heartRate.service);
		const measurement = uuid(GATT.heartRate.measurement);
		const fake = fakePlugin({}, [{ uuid: service, characteristics: [measurement] }]);
		const device = await pick(fake);
		const server = await device.gatt!.connect();
		const characteristic = await (
			await server.getPrimaryService(service)
		).getCharacteristic(measurement);
		const received: number[][] = [];
		const stop = await notify(characteristic, (bytes) => received.push([...bytes]));
		await characteristic.startNotifications();
		fake.emitNotification({
			id: device.id,
			service,
			characteristic: measurement,
			bytes: [0, 120]
		});
		expect(received).toEqual([[0, 120]]);
		expect([...new Uint8Array(characteristic.value!.buffer)]).toEqual([0, 120]);
		stop();
		fake.emitNotification({
			id: device.id,
			service,
			characteristic: measurement,
			bytes: [0, 121]
		});
		expect(received).toHaveLength(1);
	});

	it('turns a plugin disconnect into the web link-loss event', async () => {
		const fake = fakePlugin();
		const device = await pick(fake);
		await device.gatt!.connect();
		let lost = 0;
		device.addEventListener('gattserverdisconnected', () => lost++);
		fake.emitDisconnect(device.id);
		expect(lost).toBe(1);
		expect(device.gatt?.connected).toBe(false);
	});

	it('releases the link on an explicit disconnect', async () => {
		const fake = fakePlugin();
		const device = await pick(fake);
		const server = await device.gatt!.connect();
		server.disconnect();
		expect(fake.calls.disconnect).toEqual([device.id]);
		expect(server.connected).toBe(false);
	});

	it('surfaces a refused connection with the native message', async () => {
		const fake = fakePlugin({
			connect: async () => ({
				ok: false as const,
				error: { reason: 'unavailable' as const, message: 'Connection failed.' }
			})
		});
		const device = await pick(fake);
		await expect(device.gatt!.connect()).rejects.toThrow('Connection failed.');
		expect(device.gatt?.connected).toBe(false);
	});
});

describe('existing gateways over the native adapter', () => {
	it('streams heart rate from raw plugin bytes with no gateway changes', async () => {
		const service = uuid(GATT.heartRate.service);
		const measurement = uuid(GATT.heartRate.measurement);
		const fake = fakePlugin({}, [{ uuid: service, characteristics: [measurement] }]);
		const bluetooth = nativeBluetooth(fake.plugin);
		const gateway = HeartRateGateway({ clock: manualClock(), bluetooth });
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		for await (const info of gateway.scan()) {
			const connected = await gateway.connect(info.id);
			expect(connected.ok).toBe(true);
		}
		fake.emitNotification({
			id: 'AA:BB:CC:DD:EE:FF',
			service,
			characteristic: measurement,
			bytes: [0, 120]
		});
		expect(samples).toHaveLength(1);
		expect(samples[0].hr).toBe(120);
		await gateway.disconnect();
	});
});

it('asks one thing at a time, and misses a part the way a browser does', async () => {
	const service = uuid(GATT.heartRate.service);
	const measurement = uuid(GATT.heartRate.measurement);
	let busy = 0;
	let most = 0;
	const slow = async () => {
		most = Math.max(most, ++busy);
		await new Promise((resolve) => setTimeout(resolve, 1));
		busy--;
		return { ok: true as const, value: { bytes: [1] } };
	};
	const fake = fakePlugin({ read: slow }, [{ uuid: service, characteristics: [measurement] }]);
	const device = await pick(fake);
	const found = await (await device.gatt!.connect()).getPrimaryService(service);
	const characteristic = await found.getCharacteristic(measurement);
	await Promise.all([1, 2, 3].map(() => characteristic.readValue()));
	expect(most).toBe(1);
	// The trainer code tells a missing part from a broken link by this name.
	await expect(found.getCharacteristic(uuid(0x2acd))).rejects.toMatchObject({
		name: 'NotFoundError'
	});
});
