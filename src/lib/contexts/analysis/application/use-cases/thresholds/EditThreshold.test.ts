// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { EditThreshold } from './EditThreshold';

const now = Date.parse('2026-12-13T09:30:00Z');
const from = Date.parse('2026-03-01T00:00:00Z');
const entry: ThresholdEntry = {
	id: 'ride:2026-03-01',
	sport: 'ride',
	effectiveFrom: from,
	ftp: 250,
	paceSeconds: null,
	hr: 170,
	weightKg: 72.5,
	enteredAt: 1,
	ftpOrigin: 'estimate',
	hrOrigin: 'estimate'
};
const at = { sport: 'ride', effectiveFrom: '2026-03-01' } as const;

function setup(entries: readonly ThresholdEntry[] = [entry]) {
	const repo = new MemoryThresholdHistoryRepository(entries);
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	const weighed = vi.fn();
	bus.on('WeightsChanged', weighed);
	return { repo, changed, weighed, edit: EditThreshold(repo, fixedClock(now), bus) };
}

it('sets one value and keeps the others with their origin', async () => {
	const { repo, changed, edit } = setup();
	const saved = await edit({ ...at, field: 'hr', value: 172 });
	expect(saved).toEqual({
		ok: true,
		value: { ...entry, hr: 172, hrOrigin: undefined, enteredAt: now }
	});
	expect(saved.ok && saved.value).not.toHaveProperty('hrOrigin');
	expect(await repo.list()).toEqual([saved.ok && saved.value]);
	expect(changed).toHaveBeenCalledExactlyOnceWith({ sport: 'ride', from });
});

it('counts a typed value as typed, even when it equals the estimate', async () => {
	const { edit } = setup();
	const saved = await edit({ ...at, field: 'ftp', value: 250 });
	expect(saved.ok && saved.value).not.toHaveProperty('ftpOrigin');
});

it('clears one value without touching the rest of the day; a weight analyzes nothing', async () => {
	const { repo, changed, weighed, edit } = setup();
	expect((await edit({ ...at, field: 'ftp', value: null })).ok).toBe(true);
	expect(await repo.list()).toEqual([{ ...entry, ftp: null, ftpOrigin: undefined }]);
	expect((await edit({ ...at, field: 'weightKg', value: null })).ok).toBe(true);
	expect((await repo.list())[0]).not.toHaveProperty('weightKg');
	expect(changed).toHaveBeenCalledTimes(1);
	expect(weighed).toHaveBeenCalledExactlyOnceWith({ days: 1 });
});

it('removes the entry with its last value', async () => {
	const { repo, edit } = setup([{ ...entry, hr: null, weightKg: null }]);
	expect(await edit({ ...at, field: 'ftp', value: null })).toEqual({ ok: true, value: null });
	expect(await repo.list()).toEqual([]);
});

it('starts a new entry on a date without one and rounds weight to 0.1 kg', async () => {
	const { edit } = setup([]);
	expect(await edit({ ...at, field: 'weightKg', value: 71.26 })).toMatchObject({
		ok: true,
		value: { id: 'ride:2026-03-01', ftp: null, hr: null, weightKg: 71.3, enteredAt: now }
	});
});

it.each([
	[{ ...at, field: 'ftp', value: 9000 }, 'FTP must be from 30 to 2500 W.'],
	[{ ...at, field: 'paceSeconds', value: 270 }, 'Ride does not use this threshold.'],
	[
		{ ...at, effectiveFrom: '2026-12-14', field: 'hr', value: 170 },
		'Choose today or an earlier date.'
	],
	[{ ...at, effectiveFrom: 'soon', field: 'hr', value: null }, 'Choose a valid start date.'],
	[{ ...at, sport: 'curling', field: 'hr', value: null }, 'Unsupported sport: curling'],
	[{ ...at, field: 'paceSeconds', value: null }, 'This threshold entry no longer exists.'],
	[
		{ ...at, effectiveFrom: '2026-04-01', field: 'ftp', value: null },
		'This threshold entry no longer exists.'
	]
] as const)('rejects %j without a change', async (input, error) => {
	const { repo, changed, edit } = setup();
	expect(await edit(input)).toEqual({ ok: false, error });
	expect(await repo.list()).toEqual([entry]);
	expect(changed).not.toHaveBeenCalled();
});

it('reports storage failures without announcing a change', async () => {
	const { repo, changed, edit } = setup();
	vi.spyOn(repo, 'save').mockResolvedValue({ ok: false, error: 'Disk full.' });
	expect(await edit({ ...at, field: 'ftp', value: 260 })).toEqual({
		ok: false,
		error: 'Disk full.'
	});
	vi.spyOn(repo, 'get').mockRejectedValue(new Error('closed'));
	expect((await edit({ ...at, field: 'ftp', value: 260 })).ok).toBe(false);
	expect(changed).not.toHaveBeenCalled();
});
