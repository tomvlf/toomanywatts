// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { ThresholdEntry } from '../../domain/thresholds';
import { readThresholdHistory, readThresholdsInEffect } from './thresholds';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const entry = (sport: string, date: string, ftp: number | null, hr: number | null) =>
	({
		id: `${sport}:${date}`,
		sport,
		effectiveFrom: day(date),
		ftp,
		paceSeconds: null,
		hr,
		enteredAt: 0
	}) satisfies ThresholdEntry;

const repo = new MemoryThresholdHistoryRepository([
	entry('ride', '2026-01-01', 240, 170),
	entry('ride', '2026-05-01', 260, null),
	entry('run', '2026-02-01', null, 180)
]);

it('lists one sport newest first', async () => {
	const history = await readThresholdHistory(repo)('ride');
	expect(history.ok && history.value.map((row) => row.id)).toEqual([
		'ride:2026-05-01',
		'ride:2026-01-01'
	]);
});

it('resolves the thresholds in effect at a moment with their source entries', async () => {
	expect(await readThresholdsInEffect(repo)('ride', day('2026-06-01'))).toEqual({
		ok: true,
		value: { thresholds: { ftp: 260, hr: 170 }, sources: ['ride:2026-05-01', 'ride:2026-01-01'] }
	});
});

it('reports unreadable storage instead of returning an empty history', async () => {
	const broken = new MemoryThresholdHistoryRepository();
	vi.spyOn(broken, 'list').mockRejectedValue(new Error('blocked'));
	expect(await readThresholdHistory(broken)('ride')).toMatchObject({ ok: false });
	expect(await readThresholdsInEffect(broken)('ride', 0)).toMatchObject({ ok: false });
});
