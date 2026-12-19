// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { MemoryMorningReadingRepository } from '../../../domain/memory';
import { RecordMorningReadings, type MorningReadingInput } from './RecordMorningReadings';

const at = Date.parse('2026-12-19T07:00:00Z');
const day = (id: string, over: Partial<MorningReadingInput> = {}): MorningReadingInput => ({
	id,
	source: 'intervals.icu',
	restingHr: 48,
	hrv: 62.5,
	sleepSeconds: 27_000,
	sleepScore: 81,
	...over
});

it('stores changed days in range, skips empty and unchanged ones, and names them', async () => {
	const repo = new MemoryMorningReadingRepository();
	const bus = new EventBus();
	const recorded = vi.fn();
	bus.on('MorningReadingsRecorded', recorded);
	const record = RecordMorningReadings(repo, fixedClock(at), bus);
	const first = await record([
		day('2026-12-18'),
		// Out of range values become null; the day keeps what is left.
		day('2026-12-17', { restingHr: 250, hrv: 2, sleepSeconds: 90_000 }),
		// Nothing in range, or not a date: not stored.
		day('2026-12-16', { restingHr: null, hrv: null, sleepSeconds: null, sleepScore: 101 }),
		day('2026-13-45')
	]);
	expect(first).toEqual({ ok: true, value: ['2026-12-17', '2026-12-18'] });
	expect(await repo.get('2026-12-17')).toEqual({
		id: '2026-12-17',
		source: 'intervals.icu',
		at,
		restingHr: null,
		hrv: null,
		sleepSeconds: null,
		sleepScore: 81
	});
	expect(recorded).toHaveBeenCalledWith({ days: ['2026-12-17', '2026-12-18'], at });
	// The same values again write nothing and announce nothing.
	expect(await record([day('2026-12-18')])).toEqual({ ok: true, value: [] });
	expect(await record([day('2026-12-18', { hrv: 70 })])).toEqual({
		ok: true,
		value: ['2026-12-18']
	});
	expect(recorded).toHaveBeenCalledTimes(2);
});

it('reports a bad clock, an unreadable store and a failed write', async () => {
	const bus = new EventBus();
	const repo = new MemoryMorningReadingRepository();
	expect(
		(await RecordMorningReadings(repo, fixedClock(Number.NaN), bus)([day('2026-12-18')])).ok
	).toBe(false);
	const unreadable = Object.assign(new MemoryMorningReadingRepository(), {
		list: () => Promise.reject(new Error('disk'))
	});
	expect(
		(await RecordMorningReadings(unreadable, fixedClock(at), bus)([day('2026-12-18')])).ok
	).toBe(false);
	const full = Object.assign(new MemoryMorningReadingRepository(), {
		saveAll: async () => err('quota')
	});
	expect(await RecordMorningReadings(full, fixedClock(at), bus)([day('2026-12-18')])).toEqual(
		err('quota')
	);
});
