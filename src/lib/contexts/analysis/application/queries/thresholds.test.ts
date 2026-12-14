// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { ThresholdEntry } from '../../domain/thresholds';
import { memoryReader } from '$lib/shared-kernel/types';
import type { Recording } from '../../domain/model';
import {
	readFtpSuggestions,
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

it('suggests FTP entries before the first typed FTP from stored 20-minute bests only', async () => {
	const twenty = (value: number) => ({
		tss: null,
		loadMethod: 'none' as const,
		powerCurve: [{ seconds: 1200, value }]
	});
	const recordings = memoryReader<Recording>([
		{ id: 'a', sport: 'ride', recordedAt: day('2025-11-10'), performance: twenty(250) },
		{
			id: 'sim',
			sport: 'ride',
			simulated: true,
			recordedAt: day('2025-11-11'),
			performance: twenty(400)
		},
		{ id: 'run', sport: 'run', recordedAt: day('2025-11-12'), performance: twenty(400) },
		{ id: 'undated', sport: 'ride', performance: twenty(400) },
		{ id: 'later', sport: 'ride', recordedAt: day('2026-02-10'), performance: twenty(400) }
	]);
	expect(await readFtpSuggestions(recordings, repo)('ride')).toEqual({
		ok: true,
		value: [
			{
				effectiveFrom: day('2025-11-01'),
				ftp: 238,
				basis: { recordingId: 'a', at: day('2025-11-10'), watts: 250 }
			}
		]
	});
	const failing = { list: vi.fn().mockRejectedValue(new Error('blocked')), get: vi.fn() };
	const result = await readFtpSuggestions(failing, repo)('ride');
	expect(result.ok).toBe(false);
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
