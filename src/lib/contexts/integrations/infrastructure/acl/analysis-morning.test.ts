// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisMorningReadings } from './analysis-morning';

it('hands each day to Analysis as an Intervals.icu reading and passes failures on', async () => {
	const record = vi.fn(async () => ok(['2026-12-19']));
	const morning = analysisMorningReadings({ newestDay: async () => ok('2026-12-18'), record });
	expect(await morning.newestDay()).toEqual(ok('2026-12-18'));
	expect(
		await morning.record([
			{ day: '2026-12-19', restingHr: 48, hrv: 62, sleepSeconds: 27_000, sleepScore: 81 }
		])
	).toEqual(ok(['2026-12-19']));
	expect(record).toHaveBeenCalledWith([
		{
			id: '2026-12-19',
			source: 'intervals.icu',
			restingHr: 48,
			hrv: 62,
			sleepSeconds: 27_000,
			sleepScore: 81
		}
	]);
	const failing = analysisMorningReadings({
		newestDay: async () => ok(null),
		record: async () => err('quota')
	});
	expect(await failing.record([])).toEqual(err('quota'));
});
