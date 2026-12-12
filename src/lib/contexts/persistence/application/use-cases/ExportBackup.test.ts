// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryBackupStore } from '../../domain/memory';
import { ExportBackup } from './ExportBackup';

it('uses the injected time and returns the adapter receipt', async () => {
	const receipt = { bytes: 350, records: 11, savedToFile: false };
	const store = memoryBackupStore(receipt);
	const save = vi.spyOn(store, 'exportBackup');
	const run = ExportBackup(store, fixedClock(Date.parse('2026-01-01T00:00:00Z')));

	expect(await run()).toEqual(ok(receipt));
	expect(save).toHaveBeenCalledWith('2026-01-01T00:00:00.000Z');
});
