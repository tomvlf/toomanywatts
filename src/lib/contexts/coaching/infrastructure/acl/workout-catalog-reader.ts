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
			result.value.flatMap((item) => {
				const minutes = item.minutes ?? item.planningMinutes;
				if (item.trainingIntensity === null || minutes == null || item.copyOf) return [];
				return [
					{
						id: item.id,
						sport: item.sport,
						minutes,
						intensity: item.trainingIntensity,
						...(item.loadMethod && { loadMethod: item.loadMethod }),
						estimatedTss: item.minutes === null ? null : item.estimatedTss,
						emphasis: item.emphasis,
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
