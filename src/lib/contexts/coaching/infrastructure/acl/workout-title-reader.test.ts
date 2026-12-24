// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import { workoutTitleReader } from './workout-title-reader';

it('names workouts by id', async () => {
	const items = [
		{ id: 'w1', title: 'Endurance' },
		{ id: 'w2', title: 'Sweet spot' }
	] as unknown as WorkoutCatalogItemDto[];
	const titles = await workoutTitleReader(async () => ok(items)).list();
	expect(titles.ok && [...titles.value]).toEqual([
		['w1', 'Endurance'],
		['w2', 'Sweet spot']
	]);
});

it('reports a failed catalog', async () => {
	const failed = await workoutTitleReader(async () => err('offline')).list();
	expect(failed).toEqual({ ok: false, error: 'Workouts could not read the catalog: offline' });
});
