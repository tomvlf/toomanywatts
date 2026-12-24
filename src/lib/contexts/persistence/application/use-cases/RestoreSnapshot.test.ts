// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memorySnapshots } from '../../domain/memory';
import { RestoreSnapshot } from './RestoreSnapshot';

const clock = fixedClock(Date.parse('2026-01-01T00:00:00Z'));

it('requires the typed token before requesting a restore and reports a missing snapshot', async () => {
	const store = memorySnapshots(500);
	const restore = vi.spyOn(store, 'restore');
	const bus = new EventBus();
	const restored = vi.fn();
	bus.on('TrainingDataRestored', restored);
	const run = RestoreSnapshot(store, clock, bus);
	expect(await run('unknown', '')).toEqual(err('Type RESTORE to restore a snapshot.'));
	expect(restore).not.toHaveBeenCalled();
	expect(await run('unknown', 'RESTORE')).toEqual(err('Recovery snapshot not found.'));
	expect(restore).toHaveBeenCalledExactlyOnceWith('unknown', '2026-01-01T00:00:00.000Z');
	expect(restored).not.toHaveBeenCalled();
});

it('announces a committed restore', async () => {
	const receipt = { records: 7, snapshots: 0, checkpointId: 'before' };
	const store = { ...memorySnapshots(500), restore: async () => ok(receipt) };
	const bus = new EventBus();
	const restored = vi.fn();
	bus.on('TrainingDataRestored', restored);
	expect(await RestoreSnapshot(store, clock, bus)('1', 'RESTORE')).toEqual(ok(receipt));
	expect(restored).toHaveBeenCalledExactlyOnceWith({ records: 7 });
});
