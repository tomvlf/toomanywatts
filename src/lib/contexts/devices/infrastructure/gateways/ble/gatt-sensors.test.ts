// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import { manualClock } from '../../../domain/memory';
import type { SensorSample } from '../../../domain/model';
import fixtures from '../../__fixtures__/gatt-sensors.json';
import running from '../../__fixtures__/running.json';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { fromHex } from '../../acl/bytes';
import { GATT } from '../../acl/gatt-sensors';
import {
	CadenceSpeedGateway,
	CyclingPowerGateway,
	HeartRateGateway,
	FootpodGateway
} from './gatt-sensors';
import { uuid } from './web-bluetooth';

function sensor(
	make: typeof HeartRateGateway,
	{ service, measurement }: { service: number; measurement: number }
) {
	const characteristic = new FakeCharacteristic();
	const device = new FakeDevice('sensor-1', 'Sensor', {
		[uuid(service)]: { [uuid(measurement)]: characteristic }
	});
	const bluetooth = fakeBluetooth([device]);
	const clock = manualClock();
	const gateway = make({ clock, bluetooth: () => bluetooth.api });
	const samples: SensorSample[] = [];
	gateway.onSample((sample) => samples.push(sample));
	return { gateway, characteristic, bluetooth, clock, samples };
}
async function connect({ gateway }: { gateway: ReturnType<typeof HeartRateGateway> }) {
	for await (const info of gateway.scan()) return gateway.connect(info.id);
	throw new Error('nothing picked');
}

describe('GATT sensor gateways', () => {
	it('pairs a read-only RSC footpod and streams steps/minute and km/h', async () => {
		const pod = sensor(FootpodGateway, GATT.runningSpeedCadence);
		expect(await connect(pod)).toMatchObject({
			ok: true,
			value: { protocol: 'rscs', device: { kind: 'footpod' } }
		});
		expect(pod.bluetooth.requests[0].filters).toEqual([{ services: [uuid(0x1814)] }]);
		for (const item of running.footpod) pod.characteristic.push(fromHex(item.hex));
		pod.characteristic.push(fromHex('00 01'));
		await pod.gateway.disconnect();
		pod.characteristic.push(fromHex(running.footpod[0].hex));
		expect(pod.samples).toEqual(
			running.footpod.map(({ expected }) => ({ at: 0, ...expected, hr: null, power: null }))
		);
	});

	it('knows which devices the browser still permits, without opening the picker', async () => {
		const hr = sensor(HeartRateGateway, GATT.heartRate);
		expect(await hr.gateway.permitted?.('sensor-1' as ID)).toBe(true);
		expect(await hr.gateway.permitted?.('forgotten' as ID)).toBe(false);
		expect(hr.bluetooth.requests).toEqual([]);
	});

	it('reads a strap without skin contact, which sends 0, as no heart rate', async () => {
		const hr = sensor(HeartRateGateway, GATT.heartRate);
		await connect(hr);
		hr.characteristic.push(fromHex('00 00'));
		expect(hr.samples).toMatchObject([{ hr: null }]);
	});

	it('streams heart rate only and offers no trainer control', async () => {
		const hr = sensor(HeartRateGateway, GATT.heartRate);
		const connected = await connect(hr);
		expect(connected.ok && connected.value.device.kind).toBe('hr');
		expect(hr.bluetooth.requests[0].filters).toEqual([{ services: [uuid(0x180d)] }]);
		hr.characteristic.push(fromHex('00 51'));
		hr.characteristic.push(fromHex('01'));
		expect(hr.samples).toEqual([{ at: 0, power: null, cadence: null, speed: null, hr: 81 }]);
		expect(await hr.gateway.setErgTarget(200)).toEqual({
			ok: false,
			error: 'This device does not support erg control.'
		});
		expect(hr.gateway.getCapabilities()).toMatchObject({ erg: false, telemetry: { hr: true } });
	});

	it('turns CSC counters into cadence and speed over time', async () => {
		const csc = sensor(CadenceSpeedGateway, GATT.cadenceSpeed);
		await connect(csc);
		csc.characteristic.push(fromHex('03 00 00 00 00 00 00 01 00 00 04'));
		await csc.clock.advance(1000);
		csc.characteristic.push(fromHex('03 04 00 00 00 00 04 02 00 00 08'));
		expect(csc.samples.map(({ cadence, speed }) => [cadence, speed && +speed.toFixed(3)])).toEqual([
			[null, null],
			[60, 30.312]
		]);
	});

	it('streams cycling power with crank cadence', async () => {
		const cps = sensor(CyclingPowerGateway, GATT.cyclingPower);
		await connect(cps);
		for (const row of fixtures.powerSequence) {
			await cps.clock.advance(row.at - cps.clock.now());
			cps.characteristic.push(fromHex(row.hex));
		}
		cps.characteristic.push(fromHex('25 00'));
		expect(cps.samples.map(({ power, cadence, speed }) => ({ power, cadence, speed }))).toEqual(
			fixtures.powerSequence.map(({ power, cadence }) => ({ power, cadence, speed: null }))
		);
	});
});
