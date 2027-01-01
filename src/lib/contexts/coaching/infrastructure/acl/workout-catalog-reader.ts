// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the workouts it can use in a plan.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import type { WorkoutCatalog } from '../../domain/ports';

/** Reads all workouts from the library. */
type ReadWorkoutCatalog = () => Promise<Result<readonly WorkoutCatalogItemDto[]>>;

/**
 * Adapt the Workouts query projection to Coaching's whole-workout port.
 * Unclassified items are omitted because Coaching cannot safely treat their
 * intensity as easy or hard; query failures remain explicit.
 */
export const workoutsCatalogReader = (readCatalog: ReadWorkoutCatalog): WorkoutCatalog => ({
	/** Return only explicitly classified candidates; never infer intensity from the workout name. */
	async list() {
		const result = await readCatalog();
		if (!result.ok) return err(`Workouts could not read the catalog: ${result.error}`);
		return ok(
			result.value
				.filter(
					(item): item is WorkoutCatalogItemDto & { trainingIntensity: 'easy' | 'hard' } =>
						// A copy would count as another workout, and the same one would return too soon.
						item.trainingIntensity !== null && !item.copyOf
				)
				.map((item) => ({
					id: item.id,
					sport: item.sport,
					minutes: item.minutes,
					intensity: item.trainingIntensity,
					// Library load is calibrated per sport; an absent method keeps the estimate non-comparable.
					...(item.loadMethod && { loadMethod: item.loadMethod }),
					estimatedTss: item.estimatedTss,
					emphasis: item.emphasis
				}))
		);
	}
});
