// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { keptWeights, weightRange, WEIGHT_YEARS } from './weights';

it('asks for ten years up to today in one range', () => {
	expect(weightRange('2026-12-25')).toEqual({ oldest: '2016-12-28', newest: '2026-12-25' });
	expect(WEIGHT_YEARS).toBe(10);
});

it('keeps the first weight, changes at least a week apart, and the newest', () => {
	expect(keptWeights([])).toEqual([]);
	expect(
		keptWeights([
			{ day: '2026-01-20', kg: 71 },
			{ day: '2026-01-01', kg: 72.04 },
			{ day: '2026-01-05', kg: 71.5 },
			{ day: '2026-01-08', kg: 72 },
			{ day: '2026-01-09', kg: 71.4 },
			{ day: '2026-01-22', kg: 70.8 }
		])
	).toEqual([
		{ day: '2026-01-01', kg: 72 },
		{ day: '2026-01-09', kg: 71.4 },
		{ day: '2026-01-20', kg: 71 },
		{ day: '2026-01-22', kg: 70.8 }
	]);
});

it('keeps the newest weight even when it equals the last one kept', () => {
	// Otherwise another entry between the two would stay in effect.
	expect(
		keptWeights([
			{ day: '2026-01-01', kg: 72 },
			{ day: '2026-03-01', kg: 72 },
			{ day: '2026-06-01', kg: 72 }
		]).map(({ day }) => day)
	).toEqual(['2026-01-01', '2026-06-01']);
});
