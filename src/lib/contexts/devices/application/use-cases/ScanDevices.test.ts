// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { SimulatedTrainerGateway, type DeviceGateway } from '../../domain/ports';
import { manualClock } from '../../domain/memory';
import { ScanDevices } from './ScanDevices';
it('returns the picked device, a cancelled prompt or a missing gateway', async () => {
	const sim = SimulatedTrainerGateway({ clock: manualClock() });
	const cancelled = {
		...sim,
		scan: () => ({
			[Symbol.asyncIterator]: () => ({
				next: () =>
					Promise.reject(
						new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')
					)
			})
		})
	} as DeviceGateway;
	const empty = { ...sim, async *scan() {} } as DeviceGateway;
	const scan = ScanDevices({
		gateways: (p) => ({ simulator: sim, ftms: cancelled, hrs: empty })[p as 'ftms']
	});
	expect(await scan('simulator')).toMatchObject({
		ok: true,
		value: [{ id: 'simulator', kind: 'trainer' }]
	});
	expect(await scan('ftms')).toEqual({
		ok: false,
		error: 'User cancelled the requestDevice() chooser.'
	});
	expect(await scan('hrs')).toEqual({ ok: false, error: 'No device was selected.' });
	expect(await scan('cps')).toEqual({ ok: false, error: 'cps is not available in this browser.' });
});
