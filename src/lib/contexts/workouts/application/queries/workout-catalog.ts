// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { builtins, type Workout } from '../../domain/model';
import type { WorkoutReader } from '../../domain/ports';
import type { WorkoutCatalogItemDto } from '../dto';

/**
 * Validate and project one stored workout for Coaching. Duration is the sum
 * of positive step minutes; intensity must be explicitly authored and TSS is
 * null because the Workouts context stores no calibrated load estimate.
 */
function toCatalogItem(workout: Workout): Result<WorkoutCatalogItemDto> {
	if (!workout.id.trim()) return err('Workout catalog contains an empty workout ID.');
	if (workout.steps.length === 0)
		return err(`Workout ${workout.id} has no steps for a catalog duration.`);

	let minutes = 0;
	for (const [index, step] of workout.steps.entries()) {
		if (!Number.isFinite(step.minutes) || step.minutes <= 0)
			return err(`Workout ${workout.id} step ${index + 1} has an invalid duration in minutes.`);
		minutes += step.minutes;
	}

	// Older local rows may lack the additive field; only canonical built-in IDs inherit authored metadata.
	const trainingIntensity =
		workout.trainingIntensity === undefined
			? (builtins.find((builtin) => builtin.id === workout.id)?.trainingIntensity ?? null)
			: workout.trainingIntensity;

	return ok({
		id: workout.id,
		sport: workout.sport,
		minutes,
		trainingIntensity,
		estimatedTss: null
	});
}

/**
 * Provide the public, read-only catalog projection used by Coaching plan and
 * adaptation flows. Repository failures or malformed workouts fail the
 * whole query so callers never mistake a partial catalog for an empty one.
 */
export const readWorkoutCatalog =
	(reader: WorkoutReader) => async (): Promise<Result<readonly WorkoutCatalogItemDto[]>> => {
		let workouts: readonly Workout[];
		try {
			workouts = await reader.list();
		} catch (error) {
			return err(`Cannot read workout catalog: ${String(error)}`);
		}

		// Preserve library order and expose stable IDs, never workout step copies.
		const catalog: WorkoutCatalogItemDto[] = [];
		for (const workout of workouts) {
			const item = toCatalogItem(workout);
			if (!item.ok) return item;
			catalog.push(item.value);
		}
		return ok(catalog);
	};
