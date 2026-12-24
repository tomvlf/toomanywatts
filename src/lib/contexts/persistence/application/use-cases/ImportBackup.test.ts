// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryBackupStore } from '../../domain/memory';
import { ImportBackup } from './ImportBackup';

const clock = fixedClock(Date.parse('2026-01-01T00:00:00Z'));
const receipt = { records: 2, snapshots: 1, checkpointId: 'before' };
const memory = () => memoryBackupStore({ bytes: 400, records: 2, savedToFile: false }, receipt);

it('requires the exact typed token before opening a backup file', async () => {
	const store = memory();
	const open = vi.spyOn(store, 'importBackup');
	const bus = new EventBus();
	const restored = vi.fn();
	bus.on('TrainingDataRestored', restored);
	const run = ImportBackup(store, clock, bus);

	expect(await run('restore')).toEqual(err('Type RESTORE to restore a backup.'));
	expect(await run('RESTORE ')).toEqual(err('Type RESTORE to restore a backup.'));
	expect(open).not.toHaveBeenCalled();
	expect(restored).not.toHaveBeenCalled();
	expect(await run('RESTORE')).toEqual(ok(receipt));
	expect(open).toHaveBeenCalledOnce();
	expect(restored).toHaveBeenCalledExactlyOnceWith({ records: 2 });
});

it('announces nothing when the restore failed', async () => {
	const bus = new EventBus();
	const restored = vi.fn();
	bus.on('TrainingDataRestored', restored);
	const store = { ...memory(), importBackup: async () => err('Not a backup.') };
	expect(await ImportBackup(store, clock, bus)('RESTORE')).toEqual(err('Not a backup.'));
	expect(restored).not.toHaveBeenCalled();
});
