import { describe, expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import { manualClock } from '../../../domain/ports';
import type { SensorSample } from '../../../domain/model';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { fromHex, hex } from '../../acl/bytes';
import { FTMS } from '../../acl/ftms';
import { CONNECT_TIMEOUT_MS } from './ble-gateway';
import { REPLY_TIMEOUT_MS } from './command-channel';
import { FtmsGateway } from './ftms';
import { UNSUPPORTED, uuid } from './web-bluetooth';

const ALL_TARGETS = '83 40 00 00 0c 20 00 00';
function trainer({
	features = ALL_TARGETS,
	range = '00 00 20 03 01 00',
	answer = (request: Uint8Array) => fromHex(`80 ${hex(request.slice(0, 1))} 01`)
}: {
	features?: string;
	range?: string | null;
	answer?: (request: Uint8Array) => Uint8Array | undefined;
} = {}) {
	const data = new FakeCharacteristic();
	const point = new FakeCharacteristic(undefined, answer);
	const device = new FakeDevice('kickr-1', 'KICKR CORE', {
		[uuid(FTMS.service)]: {
			[uuid(FTMS.feature)]: new FakeCharacteristic(fromHex(features)),
			[uuid(FTMS.indoorBikeData)]: data,
			[uuid(FTMS.controlPoint)]: point,
			...(range && { [uuid(FTMS.supportedPowerRange)]: new FakeCharacteristic(fromHex(range)) })
		}
	});
	const bluetooth = fakeBluetooth([device]);
	const clock = manualClock(1000);
	const gateway = FtmsGateway({ clock, bluetooth: () => bluetooth.api });
	return { gateway, device, data, point, bluetooth, clock };
}
async function picked(gateway: ReturnType<typeof trainer>['gateway']) {
	const found = [];
	for await (const info of gateway.scan()) found.push(info);
	return found;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const writes = (point: FakeCharacteristic) => point.writes.map(hex);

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
		expect(await gateway.setErgTarget(900)).toEqual({
			ok: false,
			error: 'This trainer accepts 0 to 800 W.'
		});
		expect(writes(point).slice(2)).toEqual(['05 fa 00', '11 00 00 0c fe 28 33', '04 28']);
	});

	it('reports a trainer that never answers and keeps the queue usable', async () => {
		let silent = true;
		const { gateway, clock } = trainer({
			answer: (request) =>
				silent && request[0] === 0x05 ? undefined : fromHex(`80 ${hex(request.slice(0, 1))} 01`)
		});
		const [info] = await picked(gateway);
		await gateway.connect(info.id);
		const pending = gateway.setErgTarget(200);
		await settle();
		await clock.advance(REPLY_TIMEOUT_MS);
		expect(await pending).toEqual({ ok: false, error: 'The trainer did not answer the command.' });
		silent = false;
		expect((await gateway.setErgTarget(210)).ok).toBe(true);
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
