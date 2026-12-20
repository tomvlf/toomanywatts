// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisPlanningHistoryReader } from './analysis-planning-history-reader';

it('passes Analysis snapshots through as coaching evidence', async () => {
	const reader = analysisPlanningHistoryReader(async () =>
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'supported',
				ftpWatts: 250,
				recentWeeklyMinutes: 150,
				recentWeeklyTss: 95,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 180,
				acuteTss: 22,
				chronicTss: 9
			}
		])
	);
	expect(await reader.get()).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'supported',
				ftpWatts: 250,
				recentWeeklyMinutes: 150,
				recentWeeklyTss: 95,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 180,
				acuteTss: 22,
				chronicTss: 9
			}
		])
	);
});

it('identifies Analysis failures instead of reporting missing history', async () => {
	const reader = analysisPlanningHistoryReader(async () => err('IndexedDB is closed.'));
	expect(await reader.get()).toEqual(
		err('Analysis could not read training history: IndexedDB is closed.')
	);
});
