// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { ThresholdEntry } from '../../domain/thresholds';
import { memoryReader } from '$lib/shared-kernel/types';
import type { Recording } from '../../domain/model';
import {
	readBodyWeight,
	readPaceEstimates,
	readThresholdHistory,
	readThresholdsInEffect
} from './thresholds';
import { fixedClock } from '$lib/shared-kernel/types';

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

it('estimates threshold pace from runs only and lists recent 30-minute test candidates', async () => {
	const curve = (points: Record<number, number>) => ({
		tss: null,
		loadMethod: 'none' as const,
		paceCurve: Object.entries(points).map(([seconds, value]) => ({
			seconds: Number(seconds),
			value
		}))
	});
	const recordings = memoryReader<Recording>([
		{
			id: 'intervals',
			sport: 'run',
			recordedAt: day('2026-12-01'),
			performance: curve({ 300: 220 })
		},
		{
			id: 'test',
			sport: 'run',
			recordedAt: day('2026-12-08'),
			performance: curve({ 1200: 240, 1800: 245.5 })
		},
		{
			id: 'sim',
			sport: 'run',
			simulated: true,
			recordedAt: day('2026-12-09'),
			performance: curve({ 1800: 200 })
		},
		{ id: 'ride', sport: 'ride', recordedAt: day('2026-12-09'), performance: curve({ 1800: 200 }) },
		{ id: 'old', sport: 'run', recordedAt: day('2026-08-01'), performance: curve({ 1800: 230 }) }
	]);
	const result = await readPaceEstimates(recordings, fixedClock(day('2026-12-12')))('run');
	if (!result.ok) throw Error(result.error);
	expect(result.value.criticalSpeed).toMatchObject({
		ok: true,
		value: { source: 'critical-speed', effectiveFrom: day('2026-12-01') }
	});
	expect(result.value.tests).toEqual([
		expect.objectContaining({
			source: 'thirty-minute-test',
			paceSeconds: 246,
			basis: [expect.objectContaining({ recordingId: 'test' })]
		})
	]);
	const none = await readPaceEstimates(
		memoryReader<Recording>([]),
		fixedClock(day('2026-12-12'))
	)('run');
	expect(none).toMatchObject({ ok: true, value: { criticalSpeed: { ok: false }, tests: [] } });
});

it('reads the latest body weight in effect across sports, or null', async () => {
	const weights = new MemoryThresholdHistoryRepository([
		{ ...entry('ride', '2026-01-01', 240, null), weightKg: 74 },
		{ ...entry('run', '2026-04-01', null, 180), weightKg: 72 },
		{ ...entry('ride', '2026-05-01', 260, null) },
		{ ...entry('ride', '2026-09-01', 270, null), weightKg: 70 }
	]);
	expect(await readBodyWeight(weights)(day('2026-06-01'))).toEqual({ ok: true, value: 72 });
	expect(await readBodyWeight(weights)(day('2026-12-01'))).toEqual({ ok: true, value: 70 });
	expect(await readBodyWeight(weights)(day('2025-12-01'))).toEqual({ ok: true, value: null });
});
