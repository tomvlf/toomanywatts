// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../domain/ports';
import type { SensorSample } from '../../../domain/model';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { fromHex, hex } from '../../acl/bytes';
import { WCPS } from '../../acl/wcps';
import { WahooWcpsGateway } from './wcps';
import { uuid } from './web-bluetooth';

function kickr(answer = (request: Uint8Array) => Uint8Array.from([1, request[0]])) {
	const measurement = new FakeCharacteristic();
	const control = new FakeCharacteristic(undefined, answer);
	const device = new FakeDevice('kickr-core', 'KICKR CORE 5D2A', {
		[uuid(WCPS.service)]: { [uuid(WCPS.measurement)]: measurement, [WCPS.control]: control }
	});
	const bluetooth = fakeBluetooth([device]);
	const clock = manualClock();
	const gateway = WahooWcpsGateway({ clock, bluetooth: () => bluetooth.api });
	return { gateway, measurement, control, bluetooth, clock };
}
async function connect(gateway: ReturnType<typeof WahooWcpsGateway>) {
	for await (const info of gateway.scan()) return gateway.connect(info.id);
	throw new Error('nothing picked');
}

describe('WahooWcpsGateway', () => {
	it('filters the picker on KICKR names and runs the unlock handshake', async () => {
		const { gateway, control, bluetooth } = kickr();
		const connected = await connect(gateway);
		expect(connected.ok && connected.value.capabilities).toMatchObject({ erg: true, slope: true });
		expect(bluetooth.requests[0].filters).toEqual([
			{ services: [uuid(0x1818)], namePrefix: 'KICKR' },
			{ services: [uuid(0x1818)], namePrefix: 'Wahoo' }
		]);
		expect(control.writes.map(hex)).toEqual(['20 ee fc', '43 40 1f 04 00 90 01', '48 3a 52']);
	});

	it('restores SIM mode before a grade after ERG', async () => {
		const { gateway, control } = kickr();
		await connect(gateway);
		await gateway.setSlope(4.8);
		await gateway.setErgTarget(200);
		await gateway.setSlope(1);
		await gateway.setResistance(40);
		expect(control.writes.slice(3).map(hex)).toEqual([
			'46 24 86',
			'42 c8 00',
			'43 40 1f 04 00 90 01',
			'46 47 81',
			'40 65 26'
		]);
	});

	it('reports a rejected grade and a refused unlock', async () => {
		let reject = false;
		const rejecting = kickr((request) =>
			Uint8Array.from([reject && request[0] === 0x43 ? 2 : 1, request[0]])
		);
		await connect(rejecting.gateway);
		reject = true;
		await rejecting.gateway.setErgTarget(150);
		expect(await rejecting.gateway.setSlope(2)).toEqual({
			ok: false,
			error: 'The trainer rejected the command.'
		});
		const locked = kickr((request) => Uint8Array.from([2, request[0]]));
		expect(await connect(locked.gateway)).toEqual({
			ok: false,
			error: 'The KICKR did not unlock: The trainer rejected the command.'
		});
	});

	it('streams power, crank cadence and wheel speed from the power measurement', async () => {
		const { gateway, measurement, clock } = kickr();
		await connect(gateway);
		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		measurement.push(fromHex('30 00 c8 00 00 00 00 00 00 00 01 00 00 04'));
		await clock.advance(1000);
		measurement.push(fromHex('30 00 d2 00 04 00 00 00 00 08 02 00 00 08'));
		measurement.push(fromHex('30 00'));
		expect(
			samples.map(({ power, cadence, speed }) => [power, cadence, speed && +speed.toFixed(3)])
		).toEqual([
			[200, null, null],
			[210, 60, 30.312]
		]);
	});
});
