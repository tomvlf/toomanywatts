// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { memoryEraseStore } from '../../domain/memory';
import { EraseAllData } from './EraseAllData';

it('calls the eraser only after exact confirmation and reports the count actually erased', async () => {
	const store = memoryEraseStore([{ id: 'ride' }]);
	const erase = vi.spyOn(store, 'eraseAll');
	const run = EraseAllData(store, fixedClock(Date.parse('2026-01-01T00:00:00Z')));
	expect(await run('ERASE ')).toEqual(err('Type ERASE to erase all local data.'));
	expect(erase).not.toHaveBeenCalled();
	expect(await run('ERASE')).toEqual(ok({ records: 1 }));
	expect(erase).toHaveBeenCalledExactlyOnceWith('2026-01-01T00:00:00.000Z');
	expect(await run('ERASE')).toEqual(ok({ records: 0 }));
});
