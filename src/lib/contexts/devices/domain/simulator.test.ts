// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { SPORTS, registerSports } from '$lib/shared-kernel/sports';
import { manualClock } from './memory';
import {
	ROAD_DEFAULTS,
	SimulatedTrainerGateway,
	ramp,
	resistivePower,
	speedFromPower
} from './simulator';
import type { SensorSample } from './model';

async function ride(
	minutes: number,
	setup?: (sim: ReturnType<typeof SimulatedTrainerGateway>) => Promise<unknown>,
	massKg: number | null = null
) {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({
		clock,
		massKg,
		script: ramp({ from: 100, to: 300, minutes })
	});
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	expect((await sim.connect('simulator')).ok).toBe(true);
	await setup?.(sim);
	await clock.advance(minutes * 60_000);
	return seen;
}
it('rows with the watts of the rower and the speed they give, and takes no command', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({ clock, sport: 'row' });
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	const connected = await sim.connect('simulator');
	expect(connected.ok && connected.value.capabilities).toMatchObject({
		erg: false,
		resistance: false,
		speed: false,
		telemetry: { power: true, cadence: true, speed: true, hr: true }
	});
	expect((await sim.setErgTarget(300)).ok).toBe(false);
	await clock.advance(60_000);
	expect(seen).toHaveLength(60);
	const last = seen.at(-1)!;
	expect(last.cadence).toBe(24);
	expect(last.power).toBeGreaterThan(120);
	expect(last.power).toBeLessThan(200);
	// Concept2's rule: watts = 2.80 / pace³, with the pace in seconds per metre.
	expect(2.8 * (last.speed! / 3.6) ** 3).toBeCloseTo(last.power!, 6);
});
it('rows without a speed while there are no watts', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({
		clock,
		sport: 'row',
		script: () => ({ power: null, cadence: null, hr: null })
	});
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	await sim.connect('simulator');
	await clock.advance(1000);
	expect(seen).toEqual([{ at: 1000, power: null, cadence: null, hr: null, speed: null }]);
});
it('streams a scripted 100 to 300 W ramp at 1 Hz', async () => {
	const seen = await ride(2);
	expect(seen).toHaveLength(120);
	// Owner rule: 90 rpm while pedalling, 60 bpm + 0.4 bpm/W.
	expect(seen[0]).toMatchObject({ at: 1000, power: 102, cadence: 90, hr: 101 });
	expect(seen.at(-1)).toMatchObject({ at: 120_000, power: 300, hr: 180 });
	expect(seen.every((s, i) => i === 0 || s.power! >= seen[i - 1].power!)).toBe(true);
});
it('holds the ERG target and slows on a slope without changing power', async () => {
	expect((await ride(1, (sim) => sim.setErgTarget(200))).at(-1)).toMatchObject({
		power: 200,
		cadence: 90,
		hr: 140
	});
	const flat = (await ride(1, undefined, 85)).at(-1)!;
	const climb = (await ride(1, (sim) => sim.setSlope(2), 85)).at(-1)!;
	expect(climb.power).toBe(300);
	expect(climb.speed!).toBeLessThan(flat.speed!);
});
it('scales the rider power by the resistance level', async () => {
	for (const [level, watts] of [
		[100, 420],
		[0, 180],
		[50, 300]
	] as const) {
		let result: unknown;
		const seen = await ride(1, async (sim) => {
			expect(sim.getCapabilities().resistance).toBe(true);
			result = await sim.setResistance(level);
		});
		expect(result).toEqual({ ok: true, value: undefined });
		expect(seen.at(-1)).toMatchObject({ power: watts, cadence: 90 });
	}
	await ride(1, async (sim) => {
		expect((await sim.setResistance(101)).ok).toBe(false);
		expect((await sim.setResistance(-1)).ok).toBe(false);
		expect(sim.target).toBeNull();
	});
});
it('lets the newest cycling command win', async () => {
	const seen = await ride(1, async (sim) => {
		await sim.setErgTarget(150);
		await sim.setResistance(100);
	});
	expect(seen.at(-1)?.power).toBe(420);
});
const kmh = (
	watts: number,
	grade = 0,
	rider: Parameters<typeof speedFromPower>[2] = { massKg: 85 }
) => {
	const result = speedFromPower(watts, grade, rider);
	if (!result.ok) throw Error(result.error);
	return result.value;
};
it('derives plausible road speed from power', () => {
	expect(kmh(0)).toBe(0);
	expect(kmh(200)).toBeGreaterThan(30);
	expect(kmh(200, 8)).toBeLessThan(15);
});
it('solves the steady-state power balance within 0.05 W', () => {
	const v = kmh(200) / 3.6;
	const wheel = resistivePower(v, 0, { massKg: 85 });
	expect(wheel.ok && Math.abs(ROAD_DEFAULTS.efficiency * 200 - wheel.value)).toBeLessThan(0.05);
});
it('slows strictly as the grade steepens', () => {
	const speeds = [-4, 0, 2, 5, 8, 12].map((grade) => kmh(250, grade));
	expect(speeds.every((speed, i) => i === 0 || speed < speeds[i - 1])).toBe(true);
});
it('coasts downhill without power and stands still on the flat', () => {
	expect(kmh(0, -8)).toBeGreaterThan(0);
	expect(kmh(0, 0)).toBe(0);
	expect(kmh(-50, 0)).toBe(0);
});
it('uses 0.0087 N·s/m for wheel bearings', () => {
	const bearings = resistivePower(10, 0, { massKg: 85, cdA: 0, crr: 0 });
	expect(bearings.ok && bearings.value).toBeCloseTo(1.78, 10);
});
it('goes slower with twice the drag area', () => {
	expect(kmh(200, 0, { massKg: 85, cdA: 0.56 })).toBeLessThan(kmh(200));
});
it('never assumes a rider weight', () => {
	expect(speedFromPower(200, 0)).toEqual({
		ok: false,
		error: 'Rider and bike weight are needed to simulate speed.'
	});
	expect(speedFromPower(200, 0, { massKg: 0 }).ok).toBe(false);
});
it('reports a speed beyond the model ceiling as an error', () => {
	expect(speedFromPower(1e9, 0, { massKg: 85 }).ok).toBe(false);
});
it('solves well under a millisecond', () => {
	const started = performance.now();
	for (let i = 0; i < 1000; i++) speedFromPower(150 + (i % 200), (i % 20) - 10, { massKg: 80 });
	expect((performance.now() - started) / 1000).toBeLessThan(0.1);
});
it('applies a new ERG target as a step on the next sample', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({ clock, massKg: 85 });
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	await sim.connect('simulator');
	await sim.setErgTarget(150);
	await clock.advance(1000);
	expect(await sim.setErgTarget(250)).toEqual({ ok: true, value: undefined });
	await clock.advance(1000);
	expect(seen.map(({ power }) => power)).toEqual([150, 250]);
	expect(seen[1]).toMatchObject({ cadence: 90, hr: 160, speed: kmh(250) });
});
it('keeps cycling speed unmeasured without a weight and caps simulated heart rate', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({ clock, script: () => ({ power: 0, cadence: 0, hr: 60 }) });
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	await sim.connect('simulator');
	expect(sim.getCapabilities().telemetry.speed).toBe(false);
	await clock.advance(1000);
	await sim.setErgTarget(800);
	await clock.advance(1000);
	expect(seen).toEqual([
		{ at: 1000, power: 0, cadence: 0, hr: 60, speed: null },
		{ at: 2000, power: 800, cadence: 90, hr: 190, speed: null }
	]);
});
it('keeps a missing scripted reading null under ERG', async () => {
	const clock = manualClock();
	const sim = SimulatedTrainerGateway({
		clock,
		script: ramp({ hr: null })
	});
	const seen: SensorSample[] = [];
	sim.onSample((sample) => seen.push(sample));
	await sim.connect('simulator');
	await sim.setErgTarget(200);
	await clock.advance(1000);
	expect(seen[0]).toMatchObject({ power: 200, hr: null });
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
