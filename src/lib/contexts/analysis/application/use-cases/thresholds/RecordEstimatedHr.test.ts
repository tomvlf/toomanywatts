// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { RecordEstimatedHr } from './RecordEstimatedHr';

const now = Date.parse('2026-12-19T09:30:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);

function setup() {
	const repo = new MemoryThresholdHistoryRepository();
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	return { repo, changed, record: RecordEstimatedHr(repo, fixedClock(now), bus) };
}

const entry = (date: string, ftp: number | null, hr: number | null): ThresholdEntry => ({
	id: `ride:${date}`,
	sport: 'ride',
	effectiveFrom: day(date),
	ftp,
	paceSeconds: null,
	hr,
	enteredAt: 1
});

it('saves a reviewed estimate as a marked entry, keeps the other values and announces it', async () => {
	const { repo, changed, record } = setup();
	await repo.save({ ...entry('2026-12-01', 280, null), weightKg: 72, ftpOrigin: 'estimate' });
	const result = await record({ sport: 'ride', effectiveFrom: day('2026-12-01'), hr: 168 });
	expect(result).toEqual({ ok: true, value: { saved: true } });
	expect(await repo.get('ride:2026-12-01')).toEqual({
		...entry('2026-12-01', 280, 168),
		weightKg: 72,
		enteredAt: now,
		ftpOrigin: 'estimate',
		hrOrigin: 'estimate'
	});
	expect(changed).toHaveBeenCalledWith({ sport: 'ride', from: day('2026-12-01') });
});

it('never replaces a typed heart rate on the same date but updates an earlier estimate', async () => {
	const { repo, changed, record } = setup();
	await repo.save(entry('2026-12-01', null, 170));
	expect(await record({ sport: 'ride', effectiveFrom: day('2026-12-01'), hr: 165 })).toEqual({
		ok: true,
		value: { saved: false }
	});
	expect((await repo.get('ride:2026-12-01'))?.hr).toBe(170);
	expect(changed).not.toHaveBeenCalled();

	await record({ sport: 'ride', effectiveFrom: day('2026-12-05'), hr: 165 });
	await record({ sport: 'ride', effectiveFrom: day('2026-12-05'), hr: 163 });
	expect((await repo.get('ride:2026-12-05'))?.hr).toBe(163);
});

it('rejects unknown sports, bad or future dates and implausible values before writing', async () => {
	const { repo, record } = setup();
	for (const input of [
		{ sport: 'nope', effectiveFrom: day('2026-12-01'), hr: 165 },
		{ sport: 'ride', effectiveFrom: day('2026-12-01') + 5, hr: 165 },
		{ sport: 'ride', effectiveFrom: day('2026-12-20'), hr: 165 },
		{ sport: 'ride', effectiveFrom: day('2026-12-01'), hr: 165.5 },
		{ sport: 'ride', effectiveFrom: day('2026-12-01'), hr: 90 },
		{ sport: 'ride', effectiveFrom: day('2026-12-01'), hr: 230 }
	])
		expect((await record(input)).ok).toBe(false);
	expect(await repo.list()).toEqual([]);
});
