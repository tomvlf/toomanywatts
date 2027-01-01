// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import { workoutsCatalogReader } from './workout-catalog-reader';

/** Verify the ACL keeps stable facts, omits unclassified candidates and preserves null TSS. */
it('projects only explicitly classified workout references for Coaching', async () => {
	const readCatalog = vi.fn(async () =>
		ok<readonly WorkoutCatalogItemDto[]>([
			{
				id: 'easy-ride',
				sport: 'Ride',
				title: 'Easy ride',
				minutes: 45,
				trainingIntensity: 'easy',
				estimatedTss: null,
				loadMethod: null,
				difficulty: null,
				emphasis: null,
				source: 'local',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
			},
			{
				id: 'library:sweet-spot',
				sport: 'ride',
				title: 'Sweet spot',
				minutes: 60,
				trainingIntensity: 'hard',
				estimatedTss: 64.5,
				loadMethod: 'powerTSS',
				difficulty: 'moderate',
				emphasis: 'sweetspot',
				source: 'library',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
			},
			{
				id: 'library:sweet-spot-again',
				sport: 'ride',
				title: 'Sweet spot again',
				minutes: 60,
				trainingIntensity: 'hard',
				estimatedTss: 64.5,
				loadMethod: 'powerTSS',
				difficulty: 'moderate',
				emphasis: 'sweetspot',
				source: 'library',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null,
				copyOf: 'library:sweet-spot'
			},
			{
				id: 'unknown-ride',
				sport: 'Ride',
				title: 'Unknown ride',
				minutes: 30,
				trainingIntensity: null,
				estimatedTss: null,
				loadMethod: null,
				difficulty: null,
				emphasis: null,
				source: 'local',
				surface: null,
				terrain: null,
				elevationM: null,
				scalableMinutes: null
			}
		])
	);

	expect(await workoutsCatalogReader(readCatalog).list()).toEqual({
		ok: true,
		value: [
			{
				id: 'easy-ride',
				sport: 'Ride',
				minutes: 45,
				intensity: 'easy',
				estimatedTss: null,
				emphasis: null
			},
			{
				id: 'library:sweet-spot',
				sport: 'ride',
				minutes: 60,
				intensity: 'hard',
				loadMethod: 'powerTSS',
				estimatedTss: 64.5,
				emphasis: 'sweetspot'
			}
		]
	});
	expect(readCatalog).toHaveBeenCalledOnce();
});

/** Keep a catalog read failure visible instead of adapting with a partial candidate pool. */
it('returns query failures without manufacturing an empty catalog', async () => {
	const readCatalog = vi.fn(async () => err('storage is unavailable'));

	expect(await workoutsCatalogReader(readCatalog).list()).toEqual({
		ok: false,
		error: 'Workouts could not read the catalog: storage is unavailable'
	});
});
