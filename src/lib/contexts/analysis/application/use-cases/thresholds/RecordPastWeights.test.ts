// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import { bodyWeightAt, type ThresholdEntry } from '../../../domain/thresholds';
import { RecordPastWeights } from './RecordPastWeights';

const now = Date.parse('2026-12-25T09:30:00Z');
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const entry = (sport: string, day: string, more: Partial<ThresholdEntry>): ThresholdEntry => ({
	id: `${sport}:${day}`,
	sport,
	effectiveFrom: at(day),
	ftp: null,
	paceSeconds: null,
	hr: null,
	enteredAt: 1,
	...more
});

function setup(entries: readonly ThresholdEntry[] = []) {
	const repo = new MemoryThresholdHistoryRepository(entries);
	const bus = new EventBus();
	const [recorded, changed] = [vi.fn(), vi.fn()];
	bus.on('PastWeightsRecorded', recorded);
	bus.on('ThresholdsChanged', changed);
	return { repo, bus, recorded, changed, record: RecordPastWeights(repo, fixedClock(now), bus) };
}

it('dates each weight and announces them once, without analyzing anything again', async () => {
	const { repo, recorded, changed, record } = setup();
	expect(
		await record([
			{ day: '2024-03-01', weightKg: 76.04 },
			{ day: '2025-08-26', weightKg: 74 }
		])
	).toEqual(ok(2));
	const entries = await repo.list();
	expect(bodyWeightAt(entries, at('2024-02-29'))).toBeNull();
	expect(bodyWeightAt(entries, at('2025-08-25'))).toBe(76);
	expect(bodyWeightAt(entries, at('2025-08-26'))).toBe(74);
	expect(recorded).toHaveBeenCalledExactlyOnceWith({ days: 2 });
	expect(changed).not.toHaveBeenCalled();
});

it('keeps a weight that is there, of any sport, and the thresholds of the day', async () => {
	const estimate = entry('ride', '2025-05-01', { ftp: 250, hr: 170, ftpOrigin: 'estimate' });
	const { repo, record } = setup([
		estimate,
		entry('ride', '2025-06-01', { weightKg: 73 }),
		entry('run', '2025-07-01', { paceSeconds: 300, weightKg: 72 })
	]);
	expect(
		await record([
			{ day: '2025-05-01', weightKg: 75 },
			{ day: '2025-06-01', weightKg: 80 },
			{ day: '2025-07-01', weightKg: 80 }
		])
	).toEqual(ok(1));
	expect(await repo.get('ride:2025-05-01')).toEqual({ ...estimate, weightKg: 75, enteredAt: now });
	expect((await repo.get('ride:2025-06-01'))?.weightKg).toBe(73);
	expect(await repo.get('ride:2025-07-01')).toBeUndefined();
});

it('leaves out implausible, invalid and future days', async () => {
	const { repo, recorded, record } = setup();
	expect(
		await record([
			{ day: '2025-05-01', weightKg: 7 },
			{ day: '2025-02-30', weightKg: 70 },
			{ day: '2026-12-26', weightKg: 70 }
		])
	).toEqual(ok(0));
	expect(await repo.list()).toEqual([]);
	expect(recorded).not.toHaveBeenCalled();
});

it('keeps a weight saved while it was reading, and reports storage failures', async () => {
	const row = [{ day: '2025-05-01', weightKg: 75 }];
	const race = setup([entry('ride', '2025-05-01', { weightKg: 73 })]);
	vi.spyOn(race.repo, 'list').mockResolvedValue([]);
	expect(await race.record(row)).toEqual(ok(0));
	expect((await race.repo.get('ride:2025-05-01'))?.weightKg).toBe(73);
	expect(race.recorded).not.toHaveBeenCalled();

	const full = setup();
	vi.spyOn(full.repo, 'update').mockResolvedValue(err('full'));
	expect(await full.record(row)).toEqual(err('full'));
	vi.spyOn(full.repo, 'list').mockRejectedValue(new Error('locked'));
	expect(await full.record(row)).toEqual(err('Cannot read your body weight: Error: locked'));
	const noClock = RecordPastWeights(full.repo, fixedClock(NaN), full.bus);
	expect((await noClock(row)).ok).toBe(false);
});
