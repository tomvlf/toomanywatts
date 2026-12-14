// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { RecordEstimatedPace } from './RecordEstimatedPace';

const now = Date.parse('2026-12-13T09:30:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);

function setup() {
	const repo = new MemoryThresholdHistoryRepository();
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	return { repo, changed, record: RecordEstimatedPace(repo, fixedClock(now), bus) };
}

const typed = (date: string, paceSeconds: number | null, hr: number | null): ThresholdEntry => ({
	id: `run:${date}`,
	sport: 'run',
	effectiveFrom: day(date),
	ftp: null,
	paceSeconds,
	hr,
	enteredAt: 1
});

it('saves a reviewed estimate as a marked entry, keeps other thresholds and announces it', async () => {
	const { repo, changed, record } = setup();
	await repo.save(typed('2026-12-01', null, 172));
	const result = await record({ sport: 'run', effectiveFrom: day('2026-12-01'), paceSeconds: 252 });
	expect(result).toEqual({ ok: true, value: { saved: true } });
	expect(await repo.get('run:2026-12-01')).toMatchObject({
		paceSeconds: 252,
		hr: 172,
		paceOrigin: 'estimate',
		enteredAt: now
	});
	expect(changed).toHaveBeenCalledWith({ sport: 'run', from: day('2026-12-01') });
});

it('never replaces a typed pace on the same date but updates an earlier estimate', async () => {
	const { repo, changed, record } = setup();
	await repo.save(typed('2026-12-01', 245, null));
	expect(
		await record({ sport: 'run', effectiveFrom: day('2026-12-01'), paceSeconds: 252 })
	).toEqual({ ok: true, value: { saved: false } });
	expect((await repo.get('run:2026-12-01'))?.paceSeconds).toBe(245);
	expect(changed).not.toHaveBeenCalled();

	await record({ sport: 'run', effectiveFrom: day('2026-12-05'), paceSeconds: 260 });
	await record({ sport: 'run', effectiveFrom: day('2026-12-05'), paceSeconds: 255 });
	expect((await repo.get('run:2026-12-05'))?.paceSeconds).toBe(255);
});

it('rejects cycling, future dates and implausible paces before writing', async () => {
	const { repo, record } = setup();
	for (const input of [
		{ sport: 'ride', effectiveFrom: day('2026-12-01'), paceSeconds: 252 },
		{ sport: 'run', effectiveFrom: day('2026-12-14'), paceSeconds: 252 },
		{ sport: 'run', effectiveFrom: day('2026-12-01') + 1, paceSeconds: 252 },
		{ sport: 'run', effectiveFrom: day('2026-12-01'), paceSeconds: 100 },
		{ sport: 'run', effectiveFrom: day('2026-12-01'), paceSeconds: 252.5 }
	])
		expect((await record(input)).ok).toBe(false);
	expect(await repo.list()).toEqual([]);
});
