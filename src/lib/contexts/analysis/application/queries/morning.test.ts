// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { MemoryMorningReadingRepository } from '../../domain/memory';
import { readMorningReadings, readNewestMorningDay } from './morning';

const reading = (id: string) => ({
	id,
	source: 'intervals.icu' as const,
	at: 1,
	restingHr: 50,
	hrv: 60,
	sleepSeconds: null,
	sleepScore: null
});

it('lists readings oldest first and names the newest day', async () => {
	const repo = new MemoryMorningReadingRepository([reading('2026-12-18'), reading('2026-12-02')]);
	expect(
		(await readMorningReadings(repo)()).ok && (await readMorningReadings(repo)())
	).toMatchObject({
		value: [{ id: '2026-12-02' }, { id: '2026-12-18' }]
	});
	expect(await readNewestMorningDay(repo)()).toEqual({ ok: true, value: '2026-12-18' });
	expect(await readNewestMorningDay(new MemoryMorningReadingRepository())()).toEqual({
		ok: true,
		value: null
	});
	const broken = Object.assign(new MemoryMorningReadingRepository(), {
		list: () => Promise.reject(new Error('disk'))
	});
	expect((await readNewestMorningDay(broken)()).ok).toBe(false);
});
