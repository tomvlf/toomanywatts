// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryEraseStore } from '../../domain/memory';
import { EraseAllData } from './EraseAllData';

it('calls the eraser only after exact confirmation and reports the count actually erased', async () => {
	const store = memoryEraseStore([{ id: 'ride' }]);
	const erase = vi.spyOn(store, 'eraseAll');
	const run = EraseAllData(store);
	expect(await run('ERASE ')).toEqual(err('Type ERASE to erase all local data.'));
	expect(erase).not.toHaveBeenCalled();
	expect(await run('ERASE')).toEqual(ok({ records: 1 }));
	expect(erase).toHaveBeenCalledOnce();
	expect(await run('ERASE')).toEqual(ok({ records: 0 }));
});
