// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { memorySnapshots } from '../../domain/memory';
import { RestoreSnapshot } from './RestoreSnapshot';

it('requires the typed token before requesting a restore and reports a missing snapshot', async () => {
	const store = memorySnapshots(500);
	const restore = vi.spyOn(store, 'restore');
	const run = RestoreSnapshot(store, fixedClock(Date.parse('2026-01-01T00:00:00Z')));
	expect(await run('unknown', '')).toEqual(err('Type RESTORE to restore a snapshot.'));
	expect(restore).not.toHaveBeenCalled();
	expect(await run('unknown', 'RESTORE')).toEqual(err('Recovery snapshot not found.'));
	expect(restore).toHaveBeenCalledExactlyOnceWith('unknown', '2026-01-01T00:00:00.000Z');
});
