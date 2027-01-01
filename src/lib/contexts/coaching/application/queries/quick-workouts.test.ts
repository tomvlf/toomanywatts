// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import { memoryWorkoutCatalog } from '../../domain/memory';
import type { WorkoutReference } from '../../domain/model';
import { QuickWorkouts } from './quick-workouts';

const workout = (over: Partial<WorkoutReference> & { id: string }): WorkoutReference => ({
	minutes: 45,
	intensity: 'easy',
	estimatedTss: 40,
	...over
});

describe('the Add sheet rows', () => {
	it('picks the nearest workout in minutes for each row, within ten', async () => {
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'ride-40', minutes: 40 }),
			workout({ id: 'ride-50', minutes: 50 }),
			workout({ id: 'ride-70', minutes: 70 }),
			workout({ id: 'hard-55', minutes: 55, intensity: 'hard' }),
			workout({ id: 'hard-80', minutes: 80, intensity: 'hard' }),
			workout({ id: 'run-35', minutes: 35, sport: 'run' }),
			workout({ id: 'run-60', minutes: 60, sport: 'run' })
		]);
		const result = await QuickWorkouts(catalog)();
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.map((row) => [row.sport, row.intensity, row.workout.id])).toEqual([
			['ride', 'easy', 'ride-40'],
			['ride', 'hard', 'hard-55'],
			['run', 'easy', 'run-35']
		]);
	});

	it('prefers a known load, then the smallest ID, when minutes are equally near', async () => {
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'a-unknown', minutes: 40, estimatedTss: null }),
			workout({ id: 'c-known', minutes: 40, estimatedTss: 35 }),
			workout({ id: 'd-known', minutes: 40, estimatedTss: 35 }),
			workout({ id: 'b-far', minutes: 60, estimatedTss: 50 })
		]);
		const result = await QuickWorkouts(catalog)();
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		// All three 40-minute workouts are equally near 45: the known load wins over
		// the unknown one, and c-known beats d-known on the smaller ID.
		expect(result.value[0]!.workout.id).toBe('c-known');
	});

	it('leaves a row out when nothing is within ten minutes', async () => {
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'ride-100', minutes: 100 }),
			workout({ id: 'hard-60', minutes: 60, intensity: 'hard' }),
			workout({ id: 'run-40', minutes: 40, sport: 'run' })
		]);
		const result = await QuickWorkouts(catalog)();
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.map((row) => row.workout.id)).toEqual(['hard-60', 'run-40']);
	});

	it('counts an untagged workout as a ride and keeps built-in workouts enough', async () => {
		// Only built-in style catalog workouts, no library entries: every row still fills.
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'endurance', minutes: 45 }),
			workout({ id: 'intervals', minutes: 60, intensity: 'hard' }),
			workout({ id: 'easy-run', minutes: 40, sport: 'run' }),
			workout({ id: 'hard-run', minutes: 40, sport: 'run', intensity: 'hard' })
		]);
		const result = await QuickWorkouts(catalog)();
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(3);
		// The hard run is not offered: the rows ask for an easy run.
		expect(result.value.map((row) => row.workout.id)).toEqual([
			'endurance',
			'intervals',
			'easy-run'
		]);
	});

	it('offers easy and hard swims but never automatically adds a test', async () => {
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'swim-easy', sport: 'swim', minutes: 40, estimatedTss: null }),
			workout({
				id: 'swim-hard',
				sport: 'swim',
				minutes: 30,
				intensity: 'hard',
				estimatedTss: null
			}),
			workout({
				id: 'swim-test',
				sport: 'swim',
				minutes: 30,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: 'test'
			}),
			workout({
				id: 'swim-css-test',
				sport: 'swim',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: 'test',
				planningSlot: 'css-test'
			})
		]);
		const result = await QuickWorkouts(catalog)();
		expect(result.ok && result.value.map((row) => row.workout.id)).toEqual([
			'swim-easy',
			'swim-hard'
		]);
	});

	it('offers an easy and a hard row', async () => {
		const catalog = memoryWorkoutCatalog([
			workout({ id: 'row-easy', sport: 'row', minutes: 40 }),
			workout({ id: 'row-hard', sport: 'row', minutes: 50, intensity: 'hard' })
		]);
		const result = await QuickWorkouts(catalog)();
		expect(
			result.ok && result.value.map((row) => [row.sport, row.intensity, row.workout.id])
		).toEqual([
			['row', 'easy', 'row-easy'],
			['row', 'hard', 'row-hard']
		]);
	});

	it('passes a catalog failure on', async () => {
		const result = await QuickWorkouts({ list: async () => err('locked') })();
		expect(result).toEqual({ ok: false, error: 'Cannot load the workouts: locked' });
	});
});
