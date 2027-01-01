// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import { manualClock } from '../../../domain/memory';
import type { SensorSample } from '../../../domain/model';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import running from '../../__fixtures__/running.json';
import { fromHex, hex } from '../../acl/bytes';
import { FTMS } from '../../acl/ftms';
import { CONNECT_TIMEOUT_MS } from './ble-gateway';
import { REPLY_TIMEOUT_MS, STALLED } from './command-channel';
import { FtmsGateway } from './ftms';
import { UNSUPPORTED, uuid } from './web-bluetooth';

const ALL_TARGETS = '83 40 00 00 0c 20 00 00';
function trainer({
	features = ALL_TARGETS,
	range = '00 00 20 03 01 00',
	answer = (request: Uint8Array) => fromHex(`80 ${hex(request.slice(0, 1))} 01`),
	controllable = true
}: {
	features?: string;
	range?: string | null;
	controllable?: boolean;
	answer?: (request: Uint8Array) => Uint8Array | undefined;
} = {}) {
	const data = new FakeCharacteristic();
	const point = new FakeCharacteristic(undefined, answer);
	const status = new FakeCharacteristic();
	const device = new FakeDevice('kickr-1', 'KICKR CORE', {
		[uuid(FTMS.service)]: {
			[uuid(FTMS.feature)]: new FakeCharacteristic(fromHex(features)),
			[uuid(FTMS.indoorBikeData)]: data,
			...(controllable && { [uuid(FTMS.controlPoint)]: point }),
			[uuid(FTMS.machineStatus)]: status,
			...(range && { [uuid(FTMS.supportedPowerRange)]: new FakeCharacteristic(fromHex(range)) })
		}
	});
	const bluetooth = fakeBluetooth([device]);
	const clock = manualClock(1000);
	const gateway = FtmsGateway({ clock, bluetooth: () => bluetooth.api });
	const notices: (string | null)[] = [];
	gateway.onNotice?.((notice) => notices.push(notice));
	return { gateway, device, data, point, status, bluetooth, clock, notices };
}
async function picked(gateway: ReturnType<typeof trainer>['gateway']) {
	const found = [];
	for await (const info of gateway.scan()) found.push(info);
	return found;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const writes = (point: FakeCharacteristic) => point.writes.map(hex);

function treadmill(features = running.features) {
	const data = new FakeCharacteristic();
	const point = new FakeCharacteristic(undefined, ([op]) => Uint8Array.of(0x80, op, 1));
	const characteristics: Record<string, FakeCharacteristic> = {
		[uuid(0x2acc)]: new FakeCharacteristic(fromHex(features)),
		[uuid(0x2acd)]: data,
		[uuid(0x2ad4)]: new FakeCharacteristic(fromHex(running.speedRange)),
		[uuid(0x2ad5)]: new FakeCharacteristic(fromHex(running.inclineRange)),
		[uuid(0x2ad9)]: point
	};
	const device = new FakeDevice('treadmill', 'Treadmill', { [uuid(0x1826)]: characteristics });
	const bluetooth = fakeBluetooth([device]);
	const gateway = FtmsGateway({ clock: manualClock(), bluetooth: () => bluetooth.api });
	return { gateway, device, data, point, characteristics };
}

/** A rowing machine with a control point, which the app must leave alone. */
function rower({ bike = false } = {}) {
	const data = new FakeCharacteristic();
	const point = new FakeCharacteristic(undefined, ([op]) => Uint8Array.of(0x80, op, 1));
	const device = new FakeDevice('rower', 'Rower', {
		[uuid(0x1826)]: {
			[uuid(0x2acc)]: new FakeCharacteristic(fromHex('02 44 00 00 04 00 00 00')),
			[uuid(0x2ad1)]: data,
			...(bike && { [uuid(0x2ad2)]: new FakeCharacteristic() }),
			[uuid(0x2ad9)]: point
		}
	});
	const bluetooth = fakeBluetooth([device]);
	const gateway = FtmsGateway({ clock: manualClock(1000), bluetooth: () => bluetooth.api });
	const samples: SensorSample[] = [];
	gateway.onSample((sample) => samples.push(sample));
	return { gateway, device, data, point, samples };
}

describe('FTMS rowing machine', () => {
	it('only listens: it reads the rower and never writes a command', async () => {
		const { gateway, device, data, point, samples } = rower();
		const connected = await gateway.connect(device.id);
		expect(connected.ok && connected.value.capabilities).toEqual({
			erg: false,
			resistance: false,
			slope: false,
			speed: false,
			incline: false,
			telemetry: { power: true, cadence: true, speed: true, hr: true }
		});
		data.push(fromHex('28 02 30 0a 00 78 00 b4 00 8c'));
		expect(samples).toEqual([{ at: 1000, power: 180, cadence: 24, speed: 15, hr: 140 }]);
		expect((await gateway.setErgTarget(200)).ok).toBe(false);
		expect((await gateway.setResistance(40)).ok).toBe(false);
		expect(writes(point)).toEqual([]);
		await gateway.disconnect();
		data.push(fromHex('28 02 30 0a 00 78 00 b4 00 8c'));
		expect(samples).toHaveLength(1);
	});

	it('puts a moment that comes in parts together, and drops one with a broken part', async () => {
		const { gateway, device, data, samples } = rower();
		await gateway.connect(device.id);
		data.push(fromHex('29 00 78 00 b4 00'));
		expect(samples).toEqual([]);
		data.push(fromHex('00 00 30 0a 00'));
		expect(samples).toEqual([{ at: 1000, power: 180, cadence: 24, speed: 15, hr: null }]);
		// The second part is cut off, so the watts of the first part are not shown later as new.
		data.push(fromHex('29 00 78 00 c8 00'));
		data.push(fromHex('00 00 30'));
		data.push(fromHex('00 00 34 0b 00'));
		expect(samples.slice(1)).toEqual([
			{ at: 1000, power: null, cadence: 26, speed: null, hr: null }
		]);
	});

	it('starts a new moment when a reading comes again, for a machine that never ends one', async () => {
		const { gateway, device, data, samples } = rower();
		await gateway.connect(device.id);
		data.push(fromHex('29 00 78 00 b4 00'));
		data.push(fromHex('29 00 7d 00 be 00'));
		expect(samples).toEqual([{ at: 1000, power: 180, cadence: null, speed: 15, hr: null }]);
	});

	it('keeps a machine that also reports as a bike a bike', async () => {
		const { gateway, device, data } = rower({ bike: true });
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect(data.notifying).toBe(false);
		expect(gateway.getCapabilities()).toMatchObject({ resistance: true });
	});
});

describe('FTMS treadmill', () => {
	it('never starts the belt and only writes explicit, in-range, on-step targets', async () => {
		const { gateway, device, data, point } = treadmill();
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect(writes(point)).toEqual(['00']);
		expect(gateway.capabilitiesFor('run')).toMatchObject({
			erg: false,
			speed: true,
			incline: true,
			telemetry: { power: false, speed: true, hr: true }
		});
		expect(gateway.capabilitiesFor('ride')).toMatchObject({
			erg: false,
			speed: false,
			incline: false
		});
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		for (const item of running.treadmill) data.push(fromHex(item.hex));
		data.push(fromHex('00 00 00'));
		expect(samples).toEqual(
			running.treadmill.map(({ expected: { speed, hr } }) => ({
				at: 0,
				power: null,
				cadence: null,
				speed,
				hr
			}))
		);
		for (const speed of [0, 20.1, 10.05, NaN])
			expect((await gateway.setSpeedTarget(speed)).ok).toBe(false);
		for (const incline of [-4, 16, 2.3]) expect((await gateway.setIncline(incline)).ok).toBe(false);
		expect((await gateway.setErgTarget(100)).ok).toBe(false);
		expect((await gateway.setSpeedTarget(6.1)).ok).toBe(true);
		expect((await gateway.setIncline(-2.5)).ok).toBe(true);
		expect(writes(point)).toEqual(['00', running.speedTarget, running.inclineTarget]);
	});

	it('keeps telemetry without allowing unsupported controls or invalid ranges', async () => {
		const { gateway, device, data, characteristics } = treadmill('08 04 00 00 02 00 00 00');
		delete characteristics[uuid(0x2ad5)];
		delete characteristics[uuid(0x2ad9)];
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect(data.notifying).toBe(true);
		expect(gateway.getCapabilities()).toMatchObject({ speed: false, incline: false });
		expect((await gateway.setSpeedTarget(6.1)).ok).toBe(false);
		expect((await gateway.setIncline(1)).ok).toBe(false);
	});

	it('discards queued commands when a connection drops', async () => {
		const { gateway, device, point } = treadmill();
		await gateway.connect(device.id);
		const pending = gateway.setSpeedTarget(6.1);
		const queued = gateway.setIncline(1);
		await Promise.resolve();
		device.drop();
		expect((await pending).ok).toBe(false);
		expect((await queued).ok).toBe(false);
		await gateway.connect(device.id);
		expect(writes(point)).toEqual(['00', running.speedTarget, '00']);
	});
});

describe('FtmsGateway', () => {
	it('opens the picker filtered on the FTMS service and connects with control granted', async () => {
		const { gateway, bluetooth, point } = trainer();
		const [info] = await picked(gateway);
		expect(info).toEqual({
			id: 'kickr-1',
			name: 'KICKR CORE',
			kind: 'trainer',
			protocols: ['ftms']
		});
		expect(bluetooth.requests[0].filters).toEqual([{ services: [uuid(0x1826)] }]);
		const connected = await gateway.connect(info.id);
		expect(connected.ok && connected.value.capabilities).toEqual({
			erg: true,
			resistance: true,
			slope: true,
			speed: false,
			incline: false,
			telemetry: { power: true, cadence: true, speed: true, hr: false }
		});
		expect(writes(point)).toEqual(['00', '07']);
	});

	it('streams indoor bike data as samples with missing values null', async () => {
		const { gateway, data } = trainer();
		const [info] = await picked(gateway);
		await gateway.connect(info.id);
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		data.push(fromHex('44 00 ca 0c a0 00 2c 01'));
		data.push(fromHex('44'));
		expect(samples).toEqual([{ at: 1000, power: 300, cadence: 80, speed: 32.74, hr: null }]);
	});

	it('writes ERG, resistance and slope commands and surfaces rejections', async () => {
		const { gateway, point } = trainer({
			answer: (request) =>
				fromHex(`80 ${hex(request.slice(0, 1))} ${request[0] === 0x04 ? '03' : '01'}`)
		});
		const [info] = await picked(gateway);
		await gateway.connect(info.id);
		expect(await gateway.setErgTarget(250)).toEqual({ ok: true, value: undefined });
		expect(await gateway.setSlope(-5)).toEqual({ ok: true, value: undefined });
		expect(await gateway.setResistance(40)).toEqual({
			ok: false,
			error: 'The trainer rejected the value.'
		});
		expect(writes(point).slice(2)).toEqual(['05 fa 00', '11 00 00 0c fe 28 33', '04 28']);
	});

	it('rides the nearest power it can give instead of staying at the interval before', async () => {
		const { gateway, device, point, notices } = trainer({ range: '32 00 20 03 01 00' });
		await gateway.connect(device.id);
		for (const watts of [300, 40, 200, 900])
			expect((await gateway.setErgTarget(watts)).ok).toBe(true);
		expect(writes(point).slice(2)).toEqual(['05 2c 01', '05 32 00', '05 c8 00', '05 20 03']);
		expect(notices).toEqual(['Trainer minimum 50 W.', null, 'Trainer maximum 800 W.']);
	});

	it('connects a bike without a control point as a sensor only', async () => {
		const { gateway, device, data } = trainer({ controllable: false });
		const connected = await gateway.connect(device.id);
		expect(connected.ok && connected.value.capabilities).toMatchObject({
			erg: false,
			resistance: false,
			slope: false,
			telemetry: { power: true, cadence: true, speed: true }
		});
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		data.push(fromHex('44 00 ca 0c a0 00 2c 01'));
		expect(samples[0].power).toBe(300);
	});

	it('stops sending commands after a 30 s silence until the trainer reconnects', async () => {
		let silent = true;
		const { gateway, device, point, clock, notices } = trainer({
			answer: (request) =>
				silent && request[0] === 0x05 ? undefined : fromHex(`80 ${hex(request.slice(0, 1))} 01`)
		});
		await gateway.connect(device.id);
		const pending = gateway.setErgTarget(200);
		await settle();
		await clock.advance(REPLY_TIMEOUT_MS - 1);
		expect(notices).toEqual([]);
		await clock.advance(1);
		expect(await pending).toEqual({ ok: false, error: 'The trainer did not answer the command.' });
		expect(notices).toEqual([STALLED]);
		silent = false;
		expect(await gateway.setErgTarget(210)).toEqual({ ok: false, error: STALLED });
		expect(writes(point)).toEqual(['00', '07', '05 c8 00']);
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect((await gateway.setErgTarget(210)).ok).toBe(true);
		expect(writes(point).slice(3)).toEqual(['00', '07', '05 d2 00']);
	});

	it('only offers the control modes the trainer advertises', async () => {
		const { gateway } = trainer({ features: '02 00 00 00 08 00 00 00', range: null });
		const [info] = await picked(gateway);
		const connected = await gateway.connect(info.id);
		expect(connected.ok && connected.value.capabilities).toMatchObject({
			erg: true,
			resistance: false,
			slope: false
		});
		expect(await gateway.setSlope(3)).toEqual({
			ok: false,
			error: 'This device does not support slope control.'
		});
		expect((await gateway.setErgTarget(1500)).ok).toBe(true);
	});

	it('fails the connection when control is refused', async () => {
		const { gateway, device } = trainer({ answer: () => fromHex('80 00 05') });
		const [info] = await picked(gateway);
		expect(await gateway.connect(info.id)).toEqual({
			ok: false,
			error: 'Trainer control was refused: The trainer did not grant control.'
		});
		expect(device.gatt.connected).toBe(false);
	});

	it('reports drops, not user disconnects, and reconnects to a permitted device', async () => {
		const { gateway, device, data } = trainer();
		const [info] = await picked(gateway);
		await gateway.connect(info.id);
		const drops: string[] = [];
		const samples: SensorSample[] = [];
		gateway.onDisconnect((reason) => drops.push(reason));
		gateway.onSample((sample) => samples.push(sample));
		device.drop();
		expect(drops).toEqual(['The Bluetooth link was lost.']);
		expect(await gateway.setErgTarget(200)).toEqual({
			ok: false,
			error: 'No trainer is connected.'
		});
		expect((await gateway.connect(info.id)).ok).toBe(true);
		data.push(fromHex('41 00 2c 01'));
		expect(samples).toHaveLength(1);
		await gateway.disconnect();
		device.drop();
		expect(drops).toHaveLength(1);
		expect(device.gatt.connected).toBe(false);
	});

	it('finds a previously permitted device without a picker', async () => {
		const { gateway } = trainer();
		expect((await gateway.connect('kickr-1' as ID)).ok).toBe(true);
		expect((await gateway.connect('other' as ID)).ok).toBe(false);
	});

	it('reports unsupported browsers, cancelled pickers and unreachable devices honestly', async () => {
		const missing = FtmsGateway({ clock: manualClock(), bluetooth: () => undefined });
		await expect(picked(missing)).rejects.toThrow(UNSUPPORTED);
		expect(await missing.connect('x' as ID)).toEqual({ ok: false, error: UNSUPPORTED });
		expect(missing.getCapabilities().erg).toBe(true);
		const { gateway, bluetooth, device } = trainer();
		bluetooth.cancel();
		await expect(picked(gateway)).rejects.toThrow('User cancelled');
		device.failConnect = 'Connection failed for unknown reason.';
		expect(await gateway.connect(device.id as ID)).toEqual({
			ok: false,
			error: 'Connection failed for unknown reason.'
		});
	});

	it('times out a connect that never completes', async () => {
		const { gateway, device, clock } = trainer();
		device.gatt.connect = () => new Promise(() => {});
		const pending = gateway.connect(device.id as ID);
		await settle();
		await clock.advance(CONNECT_TIMEOUT_MS);
		expect(await pending).toEqual({ ok: false, error: 'Connecting timed out.' });
	});
});

describe('FTMS start sequence', () => {
	/** Log indication setup and every control point write in the order they reach the trainer. */
	function traced(point: FakeCharacteristic) {
		const log: string[] = [];
		const enable = point.startNotifications.bind(point);
		const write = point.writeValue.bind(point);
		point.startNotifications = async () => {
			log.push('indications on');
			return enable();
		};
		point.writeValue = async (value: BufferSource) => {
			log.push(hex(new Uint8Array(value as Uint8Array)));
			return write(value);
		};
		return log;
	}

	it('enables indications, then requests control, then starts the bike', async () => {
		const { gateway, device, point } = trainer();
		const log = traced(point);
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect(log).toEqual(['indications on', '00', '07']);
	});

	it('sends nothing after Request Control until control is granted', async () => {
		const { gateway, device, point } = trainer({
			answer: (request) => (request[0] === 0x00 ? undefined : fromHex('80 07 01'))
		});
		const pending = gateway.connect(device.id);
		await settle();
		expect(writes(point)).toEqual(['00']);
		point.push(fromHex('80 00 01'));
		expect((await pending).ok).toBe(true);
		expect(writes(point)).toEqual(['00', '07']);
	});

	it('fails without control when indications cannot be enabled', async () => {
		const { gateway, device, point, data } = trainer();
		point.startNotifications = () =>
			Promise.reject(new DOMException('GATT error.', 'NetworkError'));
		expect(await gateway.connect(device.id)).toEqual({
			ok: false,
			error: 'Trainer control could not be set up: GATT error.'
		});
		expect(point.writes).toHaveLength(0);
		expect(data.notifying).toBe(false);
	});

	it('releases the reply listener and skips Start and telemetry when control is refused', async () => {
		const { gateway, device, point, data } = trainer({ answer: () => fromHex('80 00 05') });
		const added = vi.spyOn(point, 'addEventListener');
		const removed = vi.spyOn(point, 'removeEventListener');
		expect((await gateway.connect(device.id)).ok).toBe(false);
		expect(writes(point)).toEqual(['00']);
		expect(data.notifying).toBe(false);
		expect(removed.mock.calls).toEqual(added.mock.calls);
	});

	it('reports a Request Control that is never answered', async () => {
		const { gateway, device, point, clock } = trainer({ answer: () => undefined });
		const pending = gateway.connect(device.id);
		await settle();
		// The 20 s connect deadline ends setup before the 30 s procedure timeout.
		await clock.advance(CONNECT_TIMEOUT_MS);
		expect(await pending).toEqual({ ok: false, error: 'Connecting timed out.' });
		expect(device.gatt.connected).toBe(false);
		expect(writes(point)).toEqual(['00']);
	});

	it('reports a refused Start but still streams telemetry and accepts targets', async () => {
		const { gateway, device, data, notices } = trainer({
			answer: (request) =>
				fromHex(`80 ${hex(request.slice(0, 1))} ${request[0] === 7 ? '04' : '01'}`)
		});
		expect((await gateway.connect(device.id)).ok).toBe(true);
		await settle();
		expect(notices).toEqual([
			'The trainer refused Start. The trainer could not apply the command. Live data continues.'
		]);
		expect(data.notifying).toBe(true);
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		data.push(fromHex('44 00 ca 0c a0 00 2c 01'));
		expect(samples).toHaveLength(1);
		expect((await gateway.setErgTarget(200)).ok).toBe(true);
	});

	it('connects without waiting for Start, and a silent Start blocks targets', async () => {
		const { gateway, device, data, point, clock, notices } = trainer({
			answer: (request) =>
				request[0] === 7 ? undefined : fromHex(`80 ${hex(request.slice(0, 1))} 01`)
		});
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect(data.notifying).toBe(true);
		const target = gateway.setErgTarget(200);
		await settle();
		await clock.advance(REPLY_TIMEOUT_MS);
		expect(await target).toEqual({ ok: false, error: STALLED });
		expect(notices.at(-1)).toBe(`The trainer did not answer Start. ${STALLED}`);
		expect(writes(point)).toEqual(['00', '07']);
	});

	it('never sends Start to a treadmill, even with control granted', async () => {
		const { gateway, device, point } = treadmill();
		const log = traced(point);
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect((await gateway.setSpeedTarget(6.1)).ok).toBe(true);
		expect(log).toEqual(['indications on', '00', running.speedTarget]);
	});
});

describe('FTMS control after it is lost', () => {
	it('re-requests control before the next target after Control Permission Lost', async () => {
		const { gateway, device, point, status, notices } = trainer();
		await gateway.connect(device.id);
		await settle();
		status.push(fromHex('ff'));
		expect(notices).toEqual([
			'The trainer gave control to something else. The next target asks for it back.'
		]);
		expect((await gateway.setErgTarget(200)).ok).toBe(true);
		expect((await gateway.setErgTarget(210)).ok).toBe(true);
		expect(writes(point)).toEqual(['00', '07', '00', '05 c8 00', '05 d2 00']);
		expect(notices.at(-1)).toBeNull();
	});

	it('re-requests control after the trainer reports a Reset', async () => {
		const { gateway, device, point, status } = trainer();
		await gateway.connect(device.id);
		await settle();
		status.push(fromHex('01'));
		status.push(fromHex('08 c8 00'));
		expect((await gateway.setSlope(2)).ok).toBe(true);
		expect(writes(point).slice(2)).toEqual(['00', '11 00 00 c8 00 28 33']);
	});

	it('re-requests control after a Control Not Permitted reply', async () => {
		let permitted = false;
		const { gateway, device, point } = trainer({
			answer: (request) =>
				fromHex(`80 ${hex(request.slice(0, 1))} ${request[0] === 5 && !permitted ? '05' : '01'}`)
		});
		await gateway.connect(device.id);
		expect(await gateway.setErgTarget(200)).toEqual({
			ok: false,
			error: 'The trainer did not grant control.'
		});
		permitted = true;
		expect((await gateway.setErgTarget(200)).ok).toBe(true);
		expect(writes(point)).toEqual(['00', '07', '05 c8 00', '00', '05 c8 00']);
	});

	it('sends one Request Control for targets that wait on it together', async () => {
		const { gateway, device, point, status } = trainer();
		await gateway.connect(device.id);
		await settle();
		status.push(fromHex('ff'));
		const results = await Promise.all([gateway.setErgTarget(200), gateway.setSlope(1)]);
		expect(results.every((result) => result.ok)).toBe(true);
		expect(writes(point).slice(2)).toEqual(['00', '05 c8 00', '11 00 00 64 00 28 33']);
	});

	it('reports a refused re-request and sends no target', async () => {
		let refuse = false;
		const { gateway, device, point, status } = trainer({
			answer: (request) =>
				fromHex(`80 ${hex(request.slice(0, 1))} ${refuse && request[0] === 0 ? '05' : '01'}`)
		});
		await gateway.connect(device.id);
		await settle();
		refuse = true;
		status.push(fromHex('ff'));
		expect(await gateway.setErgTarget(200)).toEqual({
			ok: false,
			error: 'Trainer control was refused: The trainer did not grant control.'
		});
		expect(writes(point)).toEqual(['00', '07', '00']);
	});

	it('still learns of lost control from replies without a status characteristic', async () => {
		let permitted = false;
		const { gateway, device, point } = trainer({
			answer: (request) =>
				fromHex(`80 ${hex(request.slice(0, 1))} ${request[0] === 5 && !permitted ? '05' : '01'}`)
		});
		delete device.services[uuid(FTMS.service)][uuid(FTMS.machineStatus)];
		expect((await gateway.connect(device.id)).ok).toBe(true);
		expect((await gateway.setErgTarget(200)).ok).toBe(false);
		permitted = true;
		expect((await gateway.setErgTarget(200)).ok).toBe(true);
		expect(writes(point).slice(3)).toEqual(['00', '05 c8 00']);
	});
});
