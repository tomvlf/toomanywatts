// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryBackupStore } from '../../domain/memory';
import { ImportBackup } from './ImportBackup';

it('requires the exact typed token before opening a backup file', async () => {
	const receipt = { records: 2, snapshots: 1, checkpointId: 'before' };
	const store = memoryBackupStore({ bytes: 400, records: 2, savedToFile: false }, receipt);
	const open = vi.spyOn(store, 'importBackup');
	const run = ImportBackup(store, fixedClock(Date.parse('2026-01-01T00:00:00Z')));

	expect(await run('restore')).toEqual(err('Type RESTORE to restore a backup.'));
	expect(await run('RESTORE ')).toEqual(err('Type RESTORE to restore a backup.'));
	expect(open).not.toHaveBeenCalled();
	expect(await run('RESTORE')).toEqual(ok(receipt));
	expect(open).toHaveBeenCalledOnce();
});
