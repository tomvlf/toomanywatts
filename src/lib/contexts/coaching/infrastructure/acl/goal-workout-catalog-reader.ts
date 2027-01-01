// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the workouts it can use in a goal plan.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import type { GoalWorkoutCatalog } from '../../domain/goal-ports';

/** Reads all workouts from the library. */
type ReadWorkoutCatalog = () => Promise<Result<readonly WorkoutCatalogItemDto[]>>;

/**
 * Adapt the Workouts catalog query to Coaching's goal workout port (GB 5.1 / GB 5.2).
 *
 * Scalable duration variants pass through only as authored by the Workouts context.
 * Unclassified items are omitted, as in the legacy catalog reader, because Coaching
 * cannot safely treat their intensity as easy or hard. Query failures remain explicit.
 */
export const goalWorkoutCatalogReader = (readCatalog: ReadWorkoutCatalog): GoalWorkoutCatalog => ({
	/** The workouts that a goal plan can choose from. */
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
					estimatedTss: item.estimatedTss,
					emphasis: item.emphasis,
					// An absent method keeps the estimate out of load comparisons.
					...(item.loadMethod ? { loadMethod: item.loadMethod } : {}),
					...(item.scalableMinutes ? { scalableMinutes: item.scalableMinutes } : {})
				}))
		);
	}
});
