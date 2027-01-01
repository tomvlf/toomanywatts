// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import { RecordThresholdEntry, type ThresholdEntryInput } from './RecordThresholdEntry';

const now = Date.parse('2026-12-13T09:30:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const ride: ThresholdEntryInput = {
	sport: 'ride',
	effectiveFrom: '2026-03-01',
	ftp: 250,
	paceSeconds: null,
	hr: 170
};

function setup() {
	const repo = new MemoryThresholdHistoryRepository();
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	const weighed = vi.fn();
	bus.on('WeightsChanged', weighed);
	return { repo, changed, weighed, record: RecordThresholdEntry(repo, fixedClock(now), bus) };
}

it('saves one entry per sport and date, replaces a same-date save and announces the affected range', async () => {
	const { repo, changed, record } = setup();
	await record(ride);
	const result = await record({ ...ride, ftp: 255, hr: null });
	expect(result).toEqual({
		ok: true,
		value: {
			id: 'ride:2026-03-01',
			sport: 'ride',
			effectiveFrom: day('2026-03-01'),
			ftp: 255,
			paceSeconds: null,
			hr: null,
			enteredAt: now
		}
	});
	expect(await repo.list()).toEqual([result.ok && result.value]);
	expect(changed).toHaveBeenLastCalledWith({ sport: 'ride', from: day('2026-03-01') });
});

it('analyzes nothing again when only the weight changed', async () => {
	const { changed, weighed, record } = setup();
	await record(ride);
	expect(changed).toHaveBeenCalledOnce();
	expect((await record({ ...ride, weightKg: 71 })).ok).toBe(true);
	expect(changed).toHaveBeenCalledOnce();
	expect(weighed).toHaveBeenCalledExactlyOnceWith({ days: 1 });
	expect((await record({ ...ride, hr: 171, weightKg: 71 })).ok).toBe(true);
	expect(changed).toHaveBeenCalledTimes(2);
});

it('accepts today and a pace threshold for running', async () => {
	const { record } = setup();
	const result = await record({
		sport: 'run',
		effectiveFrom: '2026-12-13',
		ftp: null,
		paceSeconds: 270,
		hr: null
	});
	expect(result).toMatchObject({ ok: true, value: { id: 'run:2026-12-13', paceSeconds: 270 } });
});

it.each([
	[{ ...ride, sport: 'curling' }, /Unsupported sport/],
	[{ ...ride, effectiveFrom: '2026-02-30' }, /valid start date/],
	[{ ...ride, effectiveFrom: '2026-12-14' }, /today or an earlier date/],
	[{ ...ride, ftp: null, hr: null }, /at least one threshold/],
	[{ ...ride, ftp: 0 }, /FTP must be from 30 to 2500 W/],
	[{ ...ride, ftp: 25000 }, /FTP must be/],
	[{ ...ride, ftp: Number.NaN }, /FTP must be/],
	[{ ...ride, hr: 300 }, /heart rate must be from 60 to 250/],
	[{ ...ride, paceSeconds: 270 }, /Ride does not use this threshold/],
	[{ ...ride, sport: 'run', paceSeconds: 30, ftp: null }, /pace must be from 1:00 to 30:00/],
	[{ ...ride, sport: 'run' }, /Run does not use this threshold/]
])('rejects %j without saving or announcing', async (input, error) => {
	const { repo, changed, record } = setup();
	expect(await record(input)).toMatchObject({ ok: false, error: expect.stringMatching(error) });
	expect(await repo.list()).toEqual([]);
	expect(changed).not.toHaveBeenCalled();
});

it('reports a storage failure without announcing a change', async () => {
	const { repo, changed, record } = setup();
	vi.spyOn(repo, 'save').mockResolvedValue({ ok: false, error: 'Disk full.' });
	expect(await record(ride)).toEqual({ ok: false, error: 'Disk full.' });
	expect(changed).not.toHaveBeenCalled();
});

it('saves an optional body weight for any sport and checks its range', async () => {
	const { record } = setup();
	const saved = await record({ ...ride, ftp: null, hr: null, weightKg: 72.5 });
	expect(saved.ok && saved.value.weightKg).toBe(72.5);
	const run = await record({
		sport: 'run',
		effectiveFrom: '2026-03-01',
		ftp: null,
		paceSeconds: null,
		hr: null,
		weightKg: 70
	});
	expect(run.ok && run.value.weightKg).toBe(70);
	expect(await record({ ...ride, weightKg: 20 })).toEqual({
		ok: false,
		error: 'Body weight must be from 30 to 250 kg.'
	});
	const without = await record(ride);
	expect(without.ok && 'weightKg' in without.value).toBe(false);
});

it('keeps an unchanged estimate marked when another value of that date is saved', async () => {
	const { repo, record } = setup();
	await repo.save({
		id: 'ride:2026-03-01',
		sport: 'ride',
		effectiveFrom: day('2026-03-01'),
		ftp: 250,
		paceSeconds: null,
		hr: 165,
		enteredAt: 1,
		ftpOrigin: 'estimate',
		hrOrigin: 'estimate'
	});
	// The FTP is carried over as is; the heart rate is a new, typed one.
	const saved = await record({ ...ride, weightKg: 72 });
	expect(saved).toMatchObject({ ok: true, value: { ftp: 250, ftpOrigin: 'estimate', hr: 170 } });
	expect(saved.ok && saved.value).not.toHaveProperty('hrOrigin');
	vi.spyOn(repo, 'get').mockRejectedValue(new Error('closed'));
	expect((await record(ride)).ok).toBe(false);
});
