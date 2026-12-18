// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { DEFAULT_GEAR } from '../../domain/gearing';
import { shiftTarget } from '../../domain/shifting';
import { BAILOUT_RESISTANCE, type TrainerCommand } from '../../domain/trainer-control';
import { RideShifting, type ShiftingSnapshot } from './RideShifting';

const MASS = 84;

function harness(
	options: { grade?: () => number; answer?: (c: TrainerCommand) => Result<void> } = {}
) {
	let time = 0;
	const sent: TrainerCommand[] = [];
	const seen: ShiftingSnapshot[] = [];
	const run = RideShifting({
		massKg: MASS,
		clock: { now: () => time },
		send: async (command) => {
			sent.push(command);
			return options.answer?.(command) ?? ok(undefined);
		},
		notify: (snapshot) => seen.push(snapshot),
		...(options.grade && { grade: options.grade })
	});
	if (!run.ok) throw new Error(run.error);
	const settle = async () => {
		await Promise.resolve();
		await Promise.resolve();
	};
	return {
		run: run.value,
		sent,
		seen,
		settle,
		async second(cadence: number | null) {
			time += 1000;
			run.value.tick(cadence);
			await settle();
		}
	};
}

it('refuses to start without a body weight', () => {
	const run = RideShifting({
		massKg: null,
		clock: { now: () => 0 },
		send: async () => ok(undefined),
		notify: () => {}
	});
	expect(run).toEqual(err('Virtual shifting needs your body weight. Enter it to start.'));
});

it('sends the ERG target for cadence and gear, and a shift at once', async () => {
	const h = harness();
	expect(h.run.snapshot()).toMatchObject({ label: '12/24', targetWatts: null });
	await h.second(90);
	const start = shiftTarget(90, DEFAULT_GEAR, 0, MASS)!;
	expect(h.sent).toEqual([{ mode: 'erg', value: start }]);
	h.run.shift(1);
	await h.settle();
	expect(h.sent.at(-1)).toEqual({ mode: 'erg', value: shiftTarget(90, DEFAULT_GEAR + 1, 0, MASS) });
	expect(h.run.snapshot()).toMatchObject({ gear: DEFAULT_GEAR + 1, label: '13/24' });
});

it('follows the grade it is given, such as a course under the rider', async () => {
	let grade = 0;
	const h = harness({ grade: () => grade });
	await h.second(90);
	grade = 6;
	await h.second(90);
	expect(h.sent.at(-1)).toEqual({ mode: 'erg', value: shiftTarget(90, DEFAULT_GEAR, 6, MASS) });
	expect(h.run.snapshot().grade).toBe(6);
});

it('holds the last target without cadence and shows it as unknown', async () => {
	const h = harness();
	await h.second(90);
	const count = h.sent.length;
	for (let s = 0; s < 10; s++) await h.second(null);
	expect(h.run.snapshot().targetWatts).toBeNull();
	// Only resends of the same held target, never a new guessed one.
	expect(new Set(h.sent.slice(count).map((c) => c.value)).size).toBeLessThanOrEqual(1);
	expect(h.sent.every((c) => c.value === h.sent[0]!.value)).toBe(true);
});

it('drops to the light resistance when the rider stops pedalling, then returns to ERG', async () => {
	const h = harness();
	await h.second(90);
	for (let s = 0; s < 4; s++) await h.second(20);
	expect(h.sent.at(-1)).toEqual({ mode: 'resistance', value: BAILOUT_RESISTANCE });
	expect(h.run.snapshot().bailout.active).toBe(true);
	for (let s = 0; s < 3; s++) await h.second(90);
	expect(h.sent.at(-1)).toEqual({ mode: 'erg', value: shiftTarget(90, DEFAULT_GEAR, 0, MASS) });
});

it('stops at the end of the table and says so', async () => {
	const h = harness();
	h.run.shift(-30);
	expect(h.run.snapshot()).toMatchObject({ gear: 0, label: '1/24', limited: true });
	h.run.shift(1);
	expect(h.run.snapshot().limited).toBe(false);
	expect(h.run.setGear(24)).toEqual(err('Choose a gear from 1 to 24.'));
	expect(h.run.setGear(23)).toEqual(ok(undefined));
	expect(h.run.snapshot().label).toBe('24/24');
});

it('reports a refused command and retries later', async () => {
	let refuse = true;
	const h = harness({ answer: () => (refuse ? err('Not permitted') : ok(undefined)) });
	await h.second(90);
	expect(h.run.snapshot().trainer).toEqual({ sent: null, error: 'Not permitted' });
	refuse = false;
	await h.second(90);
	await h.second(90);
	await h.second(90);
	expect(h.run.snapshot().trainer.error).toBeNull();
	expect(h.run.snapshot().trainer.sent?.mode).toBe('erg');
});

it('sends nothing after stop', async () => {
	const h = harness();
	h.run.stop();
	await h.second(90);
	h.run.shift(1);
	expect(h.sent).toEqual([]);
});

it('reports a trainer link that throws as a refusal', async () => {
	const h = harness({
		answer: () => {
			throw new Error('GATT disconnected');
		}
	});
	await h.second(90);
	expect(h.run.snapshot().trainer.sent).toBeNull();
	expect(h.run.snapshot().trainer.error).toContain('GATT disconnected');
});
