// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryRecordingRepository } from '../../domain/memory';
import { localDay, readActivityCalendar } from './activity-calendar';

it('lists summaries newest first, undated last, keeping missing values null', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'old', recordedAt: 1_000, durationMinutes: 30, tss: 20, samples: [] },
		{ id: 'undated', sport: 'run', recordedAt: null },
		{ id: 'new', sport: 'run', recordedAt: 5_000, loadMethod: 'rTSS', simulated: true },
		{ id: 'odd', sport: 'rowing', recordedAt: 3_000 }
	]);
	const result = await readActivityCalendar(repo)();
	expect(result.ok && result.value.map((item) => item.id)).toEqual([
		'new',
		'odd',
		'old',
		'undated'
	]);
	expect(result.ok && result.value[0]).toEqual({
		id: 'new',
		sport: 'run',
		sportLabel: 'Run',
		recordedAt: 5_000,
		durationMinutes: null,
		tss: null,
		loadMethod: 'rTSS',
		simulated: true
	});
	expect(result.ok && result.value[1].sportLabel).toBe('rowing');
	expect(result.ok && result.value[2]).toMatchObject({
		sport: 'ride',
		sportLabel: 'Ride',
		tss: 20
	});
	expect(result.ok && 'samples' in result.value[2]).toBe(false);
});

it('reports unreadable storage instead of an empty history', async () => {
	const repo = new MemoryRecordingRepository();
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	expect(await readActivityCalendar(repo)()).toEqual({
		ok: false,
		error: 'Cannot read activities: Error: closed'
	});
});

it('dates by the local calendar', () => {
	const time = new Date(2026, 11, 14, 23, 30).getTime();
	expect(localDay(time)).toBe('2026-12-14');
});
