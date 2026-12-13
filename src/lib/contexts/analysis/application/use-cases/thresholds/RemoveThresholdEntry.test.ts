// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { RemoveThresholdEntry } from './RemoveThresholdEntry';

const entry: ThresholdEntry = {
	id: 'ride:2026-03-01',
	sport: 'ride',
	effectiveFrom: Date.parse('2026-03-01T00:00:00Z'),
	ftp: 250,
	paceSeconds: null,
	hr: null,
	enteredAt: 1
};

it('removes one entry and announces that activities from its date may change', async () => {
	const repo = new MemoryThresholdHistoryRepository([entry]);
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	expect(await RemoveThresholdEntry(repo, bus)(entry.id)).toEqual({ ok: true, value: undefined });
	expect(await repo.list()).toEqual([]);
	expect(changed).toHaveBeenCalledWith({ sport: 'ride', from: entry.effectiveFrom });
});

it('reports a missing entry instead of pretending it was removed', async () => {
	const repo = new MemoryThresholdHistoryRepository();
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	expect(await RemoveThresholdEntry(repo, bus)('ride:2026-03-01')).toEqual({
		ok: false,
		error: 'This threshold entry no longer exists.'
	});
	expect(changed).not.toHaveBeenCalled();
});

it('reports a storage failure without announcing a change', async () => {
	const repo = new MemoryThresholdHistoryRepository([entry]);
	vi.spyOn(repo, 'remove').mockResolvedValue({ ok: false, error: 'Disk full.' });
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	expect(await RemoveThresholdEntry(repo, bus)(entry.id)).toEqual({
		ok: false,
		error: 'Disk full.'
	});
	expect(changed).not.toHaveBeenCalled();
});
