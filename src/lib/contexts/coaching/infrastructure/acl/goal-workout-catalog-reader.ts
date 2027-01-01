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
			result.value.flatMap((item) => {
				// The swim test has a slot, not a duration: nobody knows how long it takes without a CSS.
				const minutes = item.minutes ?? item.planningMinutes;
				// A copy would count as another workout, and the same one would return too soon.
				if (item.trainingIntensity === null || minutes == null || item.copyOf) return [];
				return [
					{
						id: item.id,
						sport: item.sport,
						minutes,
						intensity: item.trainingIntensity,
						estimatedTss: item.minutes === null ? null : item.estimatedTss,
						emphasis: item.emphasis,
						// An absent method keeps the estimate out of load comparisons.
						...(item.loadMethod ? { loadMethod: item.loadMethod } : {}),
						...(item.scalableMinutes ? { scalableMinutes: item.scalableMinutes } : {}),
						...(item.minutes === null &&
							item.planningMinutes !== undefined &&
							item.sport === 'swim' &&
							item.emphasis === 'test' && { planningSlot: 'css-test' as const })
					}
				];
			})
		);
	}
});
