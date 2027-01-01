// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../domain/memory';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { GATT } from '../../acl/gatt-sensors';
import { bleDetector } from './detector';
import { CyclingPowerGateway, HeartRateGateway } from './gatt-sensors';
import { uuid } from './web-bluetooth';

function setup(device: FakeDevice) {
	const bluetooth = fakeBluetooth([device]);
	// Without getDevices the gateway can only open what the detector handed it.
	const api = { requestDevice: bluetooth.api.requestDevice };
	const clock = manualClock();
	const deps = { clock, bluetooth: () => api };
	const gateways = [HeartRateGateway(deps), CyclingPowerGateway(deps)];
	return { bluetooth, gateways, detector: bleDetector(gateways, deps) };
}
const service = ({ service, measurement }: { service: number; measurement: number }) => ({
	[uuid(service)]: { [uuid(measurement)]: new FakeCharacteristic() }
});

describe('bleDetector', () => {
	it('offers every supported service in one picker and connects the detected protocol', async () => {
		const meter = new FakeDevice('pm-1', 'Power meter', {
			...service(GATT.cyclingPower),
			...service(GATT.heartRate)
		});
		const { bluetooth, gateways, detector } = setup(meter);
		const picked = await detector.pick();
		expect(picked).toEqual({
			ok: true,
			value: {
				device: { id: 'pm-1', name: 'Power meter', kind: 'cps', protocols: ['cps'] },
				protocol: 'cps'
			}
		});
		expect(bluetooth.requests).toHaveLength(1);
		expect(bluetooth.requests[0]!.filters).toEqual([
			{ services: [uuid(GATT.heartRate.service)] },
			{ services: [uuid(GATT.cyclingPower.service)] }
		]);
		// The power gateway opens the adopted device without another picker.
		expect((await gateways[1]!.connect('pm-1' as never)).ok).toBe(true);
		expect(bluetooth.requests).toHaveLength(1);
	});

	it('disconnects and reports a device without a supported service', async () => {
		const battery = new FakeDevice('b-1', 'Lamp', { [uuid(0x180f)]: {} });
		const { detector } = setup(battery);
		const result = await detector.pick();
		expect(result.ok).toBe(false);
		expect(!result.ok && result.error).toMatch(/^Lamp: This device offers no service/);
		expect(battery.gatt.connected).toBe(false);
	});

	it('reports a cancelled picker and a link that cannot open', async () => {
		const strap = new FakeDevice('hr-1', 'Strap', service(GATT.heartRate));
		const cancelled = setup(strap);
		cancelled.bluetooth.cancel();
		const result = await cancelled.detector.pick();
		expect(!result.ok && result.error).toMatch(/cancelled/);
		strap.failConnect = 'Out of range';
		const failed = await setup(strap).detector.pick();
		expect(failed).toEqual({ ok: false, error: 'Strap: Out of range' });
	});

	it('says Web Bluetooth is missing instead of opening nothing', async () => {
		const detector = bleDetector([], { clock: manualClock(), bluetooth: () => undefined });
		expect((await detector.pick()).ok).toBe(false);
	});
});
