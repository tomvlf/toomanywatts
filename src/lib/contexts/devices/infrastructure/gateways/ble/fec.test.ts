// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../domain/ports';
import type { SensorSample } from '../../../domain/model';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { fromHex, hex } from '../../acl/bytes';
import { FEC } from '../../acl/fec';
import { FecBleGateway } from './fec';

describe('FecBleGateway', () => {
	it('tunnels control pages and streams pages 16 and 25 as samples', async () => {
		const rx = new FakeCharacteristic();
		const tx = new FakeCharacteristic();
		const device = new FakeDevice('neo-2t', 'Tacx Neo 2T 1234', {
			[FEC.service]: { [FEC.notify]: rx, [FEC.write]: tx }
		});
		const bluetooth = fakeBluetooth([device]);
		const gateway = FecBleGateway({ clock: manualClock(), bluetooth: () => bluetooth.api });
		for await (const info of gateway.scan()) expect((await gateway.connect(info.id)).ok).toBe(true);
		expect(bluetooth.requests[0].filters).toEqual([{ services: [FEC.service] }]);

		expect(await gateway.setErgTarget(200)).toEqual({ ok: true, value: undefined });
		await gateway.setSlope(5);
		await gateway.setResistance(15);
		expect(tx.writes.map(hex)).toEqual([
			'a4 09 4e 05 31 ff ff ff ff ff 20 03 0b',
			'a4 09 4e 05 33 ff ff ff ff 14 50 ff 6e',
			'a4 09 4e 05 30 ff ff ff ff ff ff 1e c8'
		]);

		const samples: SensorSample[] = [];
		gateway.onSample((sample) => samples.push(sample));
		rx.push(fromHex('a4 09 4e 05 19 03 50 2c 01 64 00 00 e5'));
		rx.push(fromHex('a4 09 4e 05 19 03 50 2c 01 64 00 00 e6'));
		rx.push(fromHex('a4 03 40 05 01 03 e0'));
		rx.push(fromHex('a4 09 4e 05 10 19 00 00 8d 20 8e 20 ec'));
		expect(samples.map(({ power, cadence, hr }) => ({ power, cadence, hr }))).toEqual([
			{ power: 100, cadence: 80, hr: null },
			{ power: null, cadence: null, hr: 142 }
		]);
	});
});
