// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads workout structures for the files attached to pushed events, through Workouts' own
 * query only.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { ID } from '$lib/shared-kernel/types';
import type { WorkoutExportDto as WorkoutsExportDto } from '$lib/contexts/workouts/application/dto';
import type { WorkoutExportSource } from '../../domain/ports';

/**
 * Adapts Workouts' export projection to the integrations DTO. Workouts writes its steps as
 * `{minutes; cadence?} & target`, the integrations side as a union of complete steps; the adapter
 * rebuilds each step so the `kind` discriminant survives. Workouts that cannot be resolved are
 * absent from the result, exactly as Workouts answers them.
 */
export function workoutExportSource(
	get: (ids: readonly ID[]) => Promise<Result<readonly WorkoutsExportDto[]>>
): WorkoutExportSource {
	return {
		get: async (ids) => {
			const found = await get(ids);
			if (!found.ok) return found;
			return ok(
				found.value.map((workout) => ({
					...workout,
					steps: workout.steps.map((step) => {
						const { minutes, cadence, ...target } = step;
						return {
							minutes,
							...(cadence === undefined ? {} : { cadence }),
							...target
						};
					})
				}))
			);
		}
	};
}
