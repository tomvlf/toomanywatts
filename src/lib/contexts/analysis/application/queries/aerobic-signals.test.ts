// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import type { Recording } from '../../domain/model';
import { readAerobicSignals } from './aerobic-signals';

const now = Date.parse('2026-12-19T12:00:00Z');
const day = 86_400_000;
const run = (
	id: string,
	daysAgo: number,
	offset: number,
	extra: Partial<Recording> = {}
): Recording => ({
	id,
	sport: 'run',
	recordedAt: now - daysAgo * day,
	durationMinutes: 100,
	performance: {
		tss: null,
		loadMethod: 'rTSS',
		decoupling: 4,
		hrSpeed: [2.5, 3, 3.5, 4].map((mps) => ({ mps, hr: 40 + 30 * mps + offset }))
	},
	...extra
});

it('reads speed stretches for runs and keeps rides, simulations and undated runs out', async () => {
	const recordings = new MemoryRecordingRepository([
		run('a', 30, 0),
		run('b', 20, 0),
		run('c', 3, 6),
		run('d', 2, 6),
		run('e', 1, 6),
		run('sim', 0.5, 30, { simulated: true }),
		run('undated', 0.5, 30, { recordedAt: null }),
		run('ride', 0.5, 30, { sport: 'ride' })
	]);
	const result = await readAerobicSignals(recordings, fixedClock(now))('run');
	expect(result).toMatchObject({
		ok: true,
		value: { raised: true, decoupling: { recordingId: 'e', percent: 4, underMark: true } }
	});
	expect(result.ok && result.value.offsets.map((o) => o.recordingId)).toEqual(['e', 'd', 'c']);
});

it('refuses sports without heart rate, unknown sports and a bad clock', async () => {
	const recordings = new MemoryRecordingRepository([]);
	expect((await readAerobicSignals(recordings, fixedClock(now))('kayak')).ok).toBe(false);
	expect((await readAerobicSignals(recordings, fixedClock(Number.NaN))('ride')).ok).toBe(false);
	expect(await readAerobicSignals(recordings, fixedClock(now))('ride')).toEqual({
		ok: true,
		value: { offsets: [], raised: false, decoupling: null }
	});
	const broken = { list: async () => Promise.reject(new Error('disk')) } as never;
	expect((await readAerobicSignals(broken, fixedClock(now))('ride')).ok).toBe(false);
});
