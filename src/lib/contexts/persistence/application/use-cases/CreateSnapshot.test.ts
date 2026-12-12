// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { memorySnapshots } from '../../domain/memory';
import { CreateSnapshot } from './CreateSnapshot';

const clock = fixedClock(Date.parse('2026-01-01T00:00:00Z'));

it('publishes the ID of a committed manual snapshot', async () => {
	const bus = new EventBus();
	const listener = vi.fn();
	bus.on('SnapshotCreated', listener);

	const result = await CreateSnapshot(memorySnapshots(205), clock, bus)();
	expect(result).toMatchObject({ ok: true, value: { reason: 'manual', sizeBytes: 205 } });
	expect(listener).toHaveBeenCalledExactlyOnceWith({ id: '1' });
});

it('does not publish when the snapshot cannot be saved', async () => {
	const bus = new EventBus();
	const listener = vi.fn();
	bus.on('SnapshotCreated', listener);
	const failure = err('Out of storage.');

	expect(
		await CreateSnapshot({ ...memorySnapshots(205), create: async () => failure }, clock, bus)()
	).toEqual(failure);
	expect(listener).not.toHaveBeenCalled();
});
