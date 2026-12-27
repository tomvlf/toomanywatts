// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import { DeleteActivity } from './DeleteActivity';

const at = Date.parse('2026-12-27T12:00:00Z');

it('deletes a stored activity and announces it once', async () => {
	const recordings = new MemoryRecordingRepository([{ id: 'ride', sport: 'ride' }]);
	const bus = new EventBus();
	const deleted = vi.fn();
	bus.on('ActivityDeleted', deleted);
	const remove = DeleteActivity(recordings, fixedClock(at), bus);

	expect(await remove('ride')).toEqual(ok(undefined));
	expect(await recordings.get('ride')).toBeUndefined();
	expect(deleted).toHaveBeenCalledWith({ id: 'ride', at });
	expect(await remove('ride')).toEqual(err('Activity not found.'));
	expect(deleted).toHaveBeenCalledTimes(1);
});

it('reports a storage failure without announcing a deletion', async () => {
	const bus = new EventBus();
	const deleted = vi.fn();
	bus.on('ActivityDeleted', deleted);
	const remove = DeleteActivity(
		{ delete: async () => err('Storage is closed.') },
		fixedClock(at),
		bus
	);

	expect(await remove('ride')).toEqual(err('Storage is closed.'));
	expect(deleted).not.toHaveBeenCalled();
});
