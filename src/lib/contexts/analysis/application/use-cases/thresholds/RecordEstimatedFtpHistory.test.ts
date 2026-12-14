// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryThresholdHistoryRepository } from '../../../domain/memory';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { RecordEstimatedFtpHistory } from './RecordEstimatedFtpHistory';

const now = Date.parse('2026-12-13T09:30:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);

function setup() {
	const repo = new MemoryThresholdHistoryRepository();
	const bus = new EventBus();
	const changed = vi.fn();
	bus.on('ThresholdsChanged', changed);
	return { repo, changed, record: RecordEstimatedFtpHistory(repo, fixedClock(now), bus) };
}

const typed = (date: string, ftp: number | null, hr: number | null): ThresholdEntry => ({
	id: `ride:${date}`,
	sport: 'ride',
	effectiveFrom: day(date),
	ftp,
	paceSeconds: null,
	hr,
	enteredAt: 1
});

it('saves reviewed estimates as marked entries and announces one change from the earliest', async () => {
	const { repo, changed, record } = setup();
	await repo.save(typed('2024-02-01', null, 168));
	await repo.save(typed('2024-03-01', 260, null));
	const result = await record({
		sport: 'ride',
		estimates: [
			{ effectiveFrom: day('2024-02-01'), ftp: 240 },
			{ effectiveFrom: day('2024-01-01'), ftp: 230 },
			{ effectiveFrom: day('2024-03-01'), ftp: 250 }
		]
	});
	expect(result).toEqual({ ok: true, value: { saved: 2, kept: 1 } });
	const stored = new Map((await repo.list()).map((entry) => [entry.id, entry]));
	expect(stored.get('ride:2024-01-01')).toEqual({
		id: 'ride:2024-01-01',
		sport: 'ride',
		effectiveFrom: day('2024-01-01'),
		ftp: 230,
		paceSeconds: null,
		hr: null,
		enteredAt: now,
		ftpOrigin: 'estimate'
	});
	// The typed heart rate survives; the typed FTP is never replaced.
	expect(stored.get('ride:2024-02-01')).toMatchObject({ ftp: 240, hr: 168, ftpOrigin: 'estimate' });
	expect(stored.get('ride:2024-03-01')).toEqual(typed('2024-03-01', 260, null));
	expect(changed).toHaveBeenCalledTimes(1);
	expect(changed).toHaveBeenCalledWith({ sport: 'ride', from: day('2024-01-01') });
});

it('validates every estimate before writing any', async () => {
	const { repo, changed, record } = setup();
	const cases = [
		[{ sport: 'run', estimates: [{ effectiveFrom: day('2024-01-01'), ftp: 250 }] }, 'FTP'],
		[{ sport: 'ride', estimates: [] }, 'at least one'],
		[{ sport: 'ride', estimates: [{ effectiveFrom: day('2024-01-01') + 1, ftp: 250 }] }, 'date'],
		[{ sport: 'ride', estimates: [{ effectiveFrom: day('2027-01-01'), ftp: 250 }] }, 'future'],
		[
			{
				sport: 'ride',
				estimates: [
					{ effectiveFrom: day('2024-01-01'), ftp: 250 },
					{ effectiveFrom: day('2024-02-01'), ftp: 12 }
				]
			},
			'30 to 2500'
		]
	] as const;
	for (const [input, message] of cases) {
		const result = await record(input);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain(message);
	}
	expect(await repo.list()).toEqual([]);
	expect(changed).not.toHaveBeenCalled();
});

it('reports a storage failure and still announces what was saved before it', async () => {
	const { repo, changed, record } = setup();
	const save = repo.save.bind(repo);
	let calls = 0;
	repo.save = async (entry) =>
		++calls === 2 ? { ok: false, error: 'Storage is full.' } : save(entry);
	const result = await record({
		sport: 'ride',
		estimates: [
			{ effectiveFrom: day('2024-02-01'), ftp: 240 },
			{ effectiveFrom: day('2024-03-01'), ftp: 250 }
		]
	});
	expect(result).toEqual({ ok: false, error: 'Storage is full.' });
	expect(changed).toHaveBeenCalledWith({ sport: 'ride', from: day('2024-02-01') });
});
