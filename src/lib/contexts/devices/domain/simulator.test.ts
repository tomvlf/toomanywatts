// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { SPORTS, registerSports } from '$lib/shared-kernel/sports';
import { manualClock } from './ports';
import { SimulatedTrainerGateway, ramp, speedFromPower } from './simulator';
import type { SensorSample } from './model';

async function ride(
	minutes: number,
	setup?: (sim: ReturnType<typeof SimulatedTrainerGateway>) => Promise<unknown>
) {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({ clock, script: ramp({ from: 100, to: 300, minutes }) });
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	expect((await sim.connect('simulator')).ok).toBe(true);
	await setup?.(sim);
	await clock.advance(minutes * 60_000);
	return seen;
}
it('streams a scripted 100 to 300 W ramp at 1 Hz', async () => {
	const seen = await ride(2);
	expect(seen).toHaveLength(120);
	expect(seen[0]).toMatchObject({ at: 1000, power: 102, cadence: 90, hr: 110 });
	expect(seen.at(-1)).toMatchObject({ at: 120_000, power: 300, hr: 160 });
	expect(seen.every((s, i) => i === 0 || s.power! >= seen[i - 1].power!)).toBe(true);
});
it('holds the ERG target and loads slope and resistance', async () => {
	expect((await ride(1, (sim) => sim.setErgTarget(200))).at(-1)?.power).toBe(200);
	expect((await ride(1, (sim) => sim.setSlope(2))).at(-1)?.power).toBe(360);
	expect((await ride(1, (sim) => sim.setResistance(100))).at(-1)?.power).toBe(450);
});
it('reports controls and connections it cannot honour', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({ clock });
	expect(await sim.setErgTarget(200)).toEqual({
		ok: false,
		error: 'Simulated trainer is not connected.'
	});
	expect((await sim.connect('kickr')).ok).toBe(false);
	sim.failConnects(1);
	expect((await sim.connect('simulator')).ok).toBe(false);
	await sim.connect('simulator');
	sim.reject('Brake overheated.');
	expect(await sim.setErgTarget(200)).toEqual({ ok: false, error: 'Brake overheated.' });
	const devices = [];
	for await (const device of sim.scan()) devices.push(device.id);
	expect(devices).toEqual(['simulator']);
});
it('derives plausible road speed from power', () => {
	expect(speedFromPower(0)).toBe(0);
	expect(speedFromPower(200)).toBeGreaterThan(30);
	expect(speedFromPower(200, 8)).toBeLessThan(15);
});
it('simulates pace with the manual clock and keeps speed independent from incline', async () => {
	const clock = manualClock(500);
	const sim = SimulatedTrainerGateway({ clock, sport: 'run' });
	const samples: SensorSample[] = [];
	sim.onSample((sample) => samples.push(sample));
	await sim.connect('simulator');
	expect(sim.getCapabilities()).toMatchObject({
		speed: true,
		incline: true,
		erg: false,
		slope: false,
		resistance: false,
		telemetry: { power: false }
	});
	expect((await sim.setErgTarget(180)).ok).toBe(false);
	await clock.advance(1000);
	expect(samples).toEqual([{ at: 1500, speed: 12, cadence: 170, hr: 110, power: null }]);
	expect((await sim.setSpeedTarget(9.1)).ok).toBe(true);
	expect((await sim.setIncline(-1)).ok).toBe(true);
	await clock.advance(1000);
	expect(samples.at(-1)).toMatchObject({ speed: 9.1, power: null });
	await sim.disconnect();
	await clock.advance(1000);
	expect(samples).toHaveLength(2);
});
it('uses an injected sport descriptor and preserves missing scripted speed', async () => {
	const registered = registerSports({ ...SPORTS.run, id: 'walk', indoorControl: ['speed'] });
	if (!registered.ok) throw Error(registered.error);
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({
		clock,
		sport: 'walk',
		registry: registered.value,
		script: (elapsed) => ({ speed: elapsed === 1000 ? 4 : null, cadence: 105, hr: null })
	});
	expect(sim.capabilitiesFor('walk')).toMatchObject({ speed: true, incline: false, erg: false });
	expect(sim.capabilitiesFor('ride')).toMatchObject({ speed: false, incline: false, erg: true });
	const samples: SensorSample[] = [];
	sim.onSample((sample) => samples.push(sample));
	await sim.connect('simulator');
	expect((await sim.setIncline(2)).ok).toBe(false);
	await clock.advance(1000);
	await sim.setSpeedTarget(5);
	await clock.advance(1000);
	expect(samples.map(({ speed }) => speed)).toEqual([4, null]);
	expect((await SimulatedTrainerGateway({ clock, sport: 'unknown' }).connect('simulator')).ok).toBe(
		false
	);
});
