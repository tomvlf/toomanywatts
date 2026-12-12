// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { memoryRecords } from '../persistence/domain/memory';
import { manualClock } from './domain/ports';
import { devices } from './module';
it('wires the simulator end to end', async () => {
	const clock = manualClock();
	const app = devices({ bus: new EventBus(), store: memoryRecords(), clock });
	expect(app.protocols).toContain('simulator');
	const found = await app.scan('simulator');
	expect(found.ok && (await app.connect('simulator', found.value[0].id)).ok).toBe(true);
	expect((await app.setMode('erg', 200)).ok).toBe(true);
	await clock.advance(1000);
	expect(app.status.list()[0].sample?.power).toBe(200);
});
it('offers the Bluetooth gateways and reports an unsupported browser honestly', async () => {
	const app = devices({ bus: new EventBus(), store: memoryRecords(), clock: manualClock() });
	expect(app.protocols).toEqual([
		'simulator',
		'ftms',
		'wcps',
		'fec-ble',
		'hrs',
		'cscs',
		'cps',
		'rscs'
	]);
	const found = await app.scan('ftms');
	expect(found.ok || found.error).toMatch(/Web Bluetooth is unavailable/);
});
it('wires pace control through the run simulator without cycling power', async () => {
	const clock = manualClock();
	const app = devices({ bus: new EventBus(), store: memoryRecords(), clock, sport: 'run' });
	await app.connect('simulator', 'simulator');
	expect((await app.setMode('erg', 200)).ok).toBe(false);
	expect((await app.setMode('speed', 10.5)).ok).toBe(true);
	expect((await app.setMode('incline', -2)).ok).toBe(true);
	await clock.advance(1000);
	expect(app.status.list()[0].sample).toMatchObject({ speed: 10.5, power: null });
});
