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
	expect(app.protocols).toEqual(['simulator', 'ftms', 'wcps', 'fec-ble', 'hrs', 'cscs', 'cps']);
	const found = await app.scan('ftms');
	expect(found.ok || found.error).toMatch(/Web Bluetooth is unavailable/);
});
