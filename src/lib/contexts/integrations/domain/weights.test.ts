// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { addDays } from './history';
import { keptWeights, weightYears, WEIGHT_YEARS } from './weights';

it('asks for ten years without a gap or an overlap', () => {
	const years = weightYears('2026-12-25');
	expect(years).toHaveLength(WEIGHT_YEARS);
	expect(years[0]).toEqual({ oldest: '2025-12-26', newest: '2026-12-25' });
	for (const [index, year] of years.slice(1).entries())
		expect(addDays(year.newest, 1)).toBe(years[index]!.oldest);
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
