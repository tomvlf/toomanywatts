// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { MemoryMorningReadingRepository } from '../../domain/memory';
import type { MorningReading } from '../../domain/morning';
import type { RecordingSummary } from '../../domain/recording-summary';
import { readHeartLimits } from './heart-limits';

const ride = (id: string, peakHr?: number, extra: Partial<RecordingSummary> = {}) =>
	({
		id,
		sport: 'ride',
		performance: { tss: 50, loadMethod: 'hrTSS', ...(peakHr && { peakHr }) },
		...extra
	}) as RecordingSummary;
const mornings = (count: number, restingHr: number | null): MorningReading[] =>
	Array.from({ length: count }, (_, index) => ({
		id: `2026-01-${String(index + 1).padStart(2, '0')}`,
		source: 'intervals.icu' as const,
		at: 0,
		restingHr,
		hrv: null,
		sleepSeconds: null,
		sleepScore: null
	}));

const read = (rows: RecordingSummary[], nights: MorningReading[]) =>
	readHeartLimits(
		{ summaries: async () => rows },
		new MemoryMorningReadingRepository(nights)
	)();

it('gives both limits when the readings and the peaks allow them', async () => {
	const result = await read([ride('a', 181), ride('b', 190)], mornings(10, 48));
	expect(result).toEqual({ ok: true, value: { resting: 48, highest: 181 } });
});

it('leaves each limit null on its own', async () => {
	const noPeaks = await read([ride('a', 181)], mornings(10, 48));
	expect(noPeaks).toEqual({ ok: true, value: { resting: 48, highest: null } });
	const noReadings = await read([ride('a', 181), ride('b', 190)], mornings(6, 48));
	expect(noReadings).toEqual({ ok: true, value: { resting: null, highest: 181 } });
});

it('hides both when they contradict each other', async () => {
	const result = await read([ride('a', 181), ride('b', 190)], mornings(10, 195));
	expect(result).toEqual({ ok: true, value: { resting: null, highest: null } });
});

it('reports a failed read instead of guessing', async () => {
	const result = await readHeartLimits(
		{
			summaries: async () => {
				throw new Error('blocked');
			}
		},
		new MemoryMorningReadingRepository([])
	)();
	expect(result.ok).toBe(false);
});
