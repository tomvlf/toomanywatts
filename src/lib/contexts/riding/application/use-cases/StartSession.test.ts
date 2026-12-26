// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryRideSessionRepository } from '../../domain/memory';
import { SaveSession } from './SaveSession';
import { StartSession } from './StartSession';

const session = { id: 's', recordingId: 'r', mode: 'indoor' as const };
it('routes eligible controls only and excludes cycling power from running', async () => {
	let now = 0;
	const run = StartSession({ ...session, sport: 'run' }, { now: () => now });
	if (!run.ok) throw Error(run.error);
	const send = vi.fn(async () => ok(undefined));
	expect((await run.value.control('erg', 100, send)).ok).toBe(false);
	await run.value.control('speed', 12, send);
	expect(send).toHaveBeenCalledExactlyOnceWith('speed', 12);
	run.value.receive({ at: 0, speed: 12, hr: 130, cadence: 165, power: 99 });
	now = 1000;
	expect(run.value.tick()).toMatchObject({ power: null, speedMps: 12 / 3.6 });
	now = 2000;
	expect(run.value.tick()).toMatchObject({ speedMps: null, hr: null, cadence: null });
});
it('uses fresh footpod speed then GPS and omits paused seconds', () => {
	let now = 0;
	const run = StartSession({ ...session, mode: 'outdoor', sport: 'run' }, { now: () => now });
	if (!run.ok) throw Error(run.error);
	const fix = { lat: 0, lng: 0, at: 1000, accuracy: 5, elevation: null, speedMps: 2 };
	run.value.receive({ at: 0, speed: 18, hr: null, cadence: 160, power: null });
	expect(run.value.withSensorSpeed(fix).speedMps).toBe(5);
	run.value.points.push({ ...fix, paused: true, grade: null });
	now = 1000;
	expect(run.value.tick()).toBeUndefined();
	run.value.points.push({ ...fix, paused: false, grade: null, at: 2000 });
	now = 2000;
	expect(run.value.tick()?.speedMps).toBe(2);
});
it('treats a missing sport as a ride retry, not a run, and rejects unknown IDs', async () => {
	const save = SaveSession(new MemoryRideSessionRepository(), new EventBus());
	expect((await save(session)).ok).toBe(true);
	expect((await save({ ...session, sport: 'ride' })).ok).toBe(true);
	expect((await save({ ...session, sport: 'run' })).ok).toBe(false);
	expect(StartSession({ ...session, sport: 'missing' }, fixedClock(0)).ok).toBe(false);
});

it('records the power meter while the trainer reports power too, and the trainer once it drops out', () => {
	let now = 0;
	const ride = StartSession({ ...session, sport: 'ride' }, { now: () => now });
	if (!ride.ok) throw Error(ride.error);
	const trainer = { id: 'kickr', trainer: true };
	const meter = { id: 'pedals', trainer: false };
	const recorded: (number | null | undefined)[][] = [];
	for (let second = 1; second <= 8; second++) {
		now = second * 1000;
		// The pedals stop after 4 s; the trainer's packet always arrives last.
		if (second <= 4)
			ride.value.receive({ at: now - 300, power: 205, cadence: 91, speed: 20, hr: null }, meter);
		ride.value.receive({ at: now - 100, power: 190, cadence: 85, speed: 33, hr: null }, trainer);
		const sample = ride.value.tick();
		recorded.push([sample?.power, sample?.cadence, Math.round((sample?.speedMps ?? 0) * 3.6)]);
	}
	// One second of the last pedal reading is still fresh.
	expect(recorded).toEqual([...Array(5).fill([205, 91, 33]), ...Array(3).fill([190, 85, 33])]);
});
