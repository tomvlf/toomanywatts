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
				minutes: 45,
				trainingIntensity: 'easy',
				estimatedTss: null
			},
			{
				id: 'unknown-ride',
				sport: 'Ride',
				minutes: 30,
				trainingIntensity: null,
				estimatedTss: null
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
				estimatedTss: null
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
