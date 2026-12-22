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

/** Verify the ACL passes authored specificity metadata and scalable variants through unchanged. */
it('projects classified goal workout references with authored specificity metadata', async () => {
	const readCatalog = vi.fn(async () =>
		ok<readonly WorkoutCatalogItemDto[]>([
			item({
				id: 'road-long',
				minutes: 180,
				surface: 'road',
				terrain: 'mountain',
				elevationM: 1500,
				scalableMinutes: [150, 180, 210]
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
				surface: 'road',
				terrain: 'mountain',
				elevationM: 1500,
				scalableMinutes: [150, 180, 210]
			},
			{
				id: 'library:indoor',
				sport: 'Ride',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				surface: null,
				terrain: null,
				elevationM: null
			}
		]
	});
	expect(readCatalog).toHaveBeenCalledOnce();
});

/** Absent metadata stays null: the ACL never fabricates specificity for indoor workouts. */
it('keeps absent specificity metadata null instead of inferring it', async () => {
	const readCatalog = vi.fn(async () =>
		ok<readonly WorkoutCatalogItemDto[]>([item({ id: 'indoor-ftp', source: 'library' })])
	);

	const result = await goalWorkoutCatalogReader(readCatalog).list();
	expect(result.ok && result.value[0]).toEqual({
		id: 'indoor-ftp',
		sport: 'ride',
		minutes: 60,
		intensity: 'easy',
		estimatedTss: null,
		surface: null,
		terrain: null,
		elevationM: null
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
