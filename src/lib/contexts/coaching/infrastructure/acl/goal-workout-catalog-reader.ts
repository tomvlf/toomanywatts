// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { WorkoutCatalogItemDto } from '$lib/contexts/workouts/application/dto';
import type { GoalWorkoutCatalog } from '../../domain/goal-ports';

type ReadWorkoutCatalog = () => Promise<Result<readonly WorkoutCatalogItemDto[]>>;

/**
 * Adapt the Workouts catalog query to Coaching's goal workout port (GB 5.1 / GB 5.2).
 *
 * Specificity metadata (surface/terrain/elevationM) and scalable duration variants pass
 * through only as authored by the Workouts context. This ACL never infers outdoor climbing
 * specificity from indoor %FTP workouts, names, tags or target steps; absent metadata stays
 * null so the planner reports a specificity-gap instead of matching dishonestly. Unclassified
 * items are omitted, as in the legacy catalog reader, because Coaching cannot safely treat
 * their intensity as easy or hard. Query failures remain explicit.
 */
export const goalWorkoutCatalogReader = (readCatalog: ReadWorkoutCatalog): GoalWorkoutCatalog => ({
	async list() {
		const result = await readCatalog();
		if (!result.ok) return err(`Workouts could not read the catalog: ${result.error}`);
		return ok(
			result.value
				.filter(
					(item): item is WorkoutCatalogItemDto & { trainingIntensity: 'easy' | 'hard' } =>
						item.trainingIntensity !== null
				)
				.map((item) => ({
					id: item.id,
					sport: item.sport,
					minutes: item.minutes,
					intensity: item.trainingIntensity,
					estimatedTss: item.estimatedTss,
					surface: item.surface,
					terrain: item.terrain,
					elevationM: item.elevationM,
					...(item.scalableMinutes ? { scalableMinutes: item.scalableMinutes } : {})
				}))
		);
	}
});
