// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import { goalWorkoutCatalogReader } from './goal-workout-catalog-reader';

const item = (overrides: Partial<WorkoutCatalogItemDto>): WorkoutCatalogItemDto => ({
	id: 'ride-1',
	sport: 'ride',
	title: 'Ride',
	minutes: 60,
	trainingIntensity: 'easy',
	estimatedTss: null,
	loadMethod: null,
	difficulty: null,
	emphasis: null,
	source: 'local',
	surface: null,
	terrain: null,
	elevationM: null,
	scalableMinutes: null,
	...overrides
});

/** Verify the ACL passes scalable duration variants through unchanged. */
it('projects classified goal workout references with scalable variants', async () => {
	const readCatalog = vi.fn(async () =>
		ok<readonly WorkoutCatalogItemDto[]>([
			item({
				id: 'road-long',
				minutes: 180,
				scalableMinutes: [150, 180, 210],
				emphasis: 'endurance'
			}),
			item({ id: 'unclassified', trainingIntensity: null }),
			item({ id: 'library:indoor', sport: 'Ride', source: 'library', trainingIntensity: 'hard' })
		])
	);

	expect(await goalWorkoutCatalogReader(readCatalog).list()).toEqual({
		ok: true,
		value: [
			{
				id: 'road-long',
				sport: 'ride',
				minutes: 180,
				intensity: 'easy',
				estimatedTss: null,
				emphasis: 'endurance',
				scalableMinutes: [150, 180, 210]
			},
			{
				id: 'library:indoor',
				sport: 'Ride',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: null
			}
		]
	});
	expect(readCatalog).toHaveBeenCalledOnce();
});

it('keeps the CSS test as an explicit slot with unknown load', async () => {
	const result = await goalWorkoutCatalogReader(async () =>
		ok([
			item({
				id: 'library:swim-css-test-400-200',
				sport: 'swim',
				minutes: null,
				planningMinutes: 60,
				trainingIntensity: 'hard',
				emphasis: 'test',
				difficulty: 'hard'
			})
		])
	).list();
	expect(result).toEqual({
		ok: true,
		value: [
			{
				id: 'library:swim-css-test-400-200',
				sport: 'swim',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: 'test',
				planningSlot: 'css-test'
			}
		]
	});
});

/** Keep a catalog read failure visible instead of planning against a partial candidate pool. */
it('returns query failures without manufacturing an empty catalog', async () => {
	const readCatalog = vi.fn(async () => err('storage is unavailable'));

	expect(await goalWorkoutCatalogReader(readCatalog).list()).toEqual({
		ok: false,
		error: 'Workouts could not read the catalog: storage is unavailable'
	});
});
