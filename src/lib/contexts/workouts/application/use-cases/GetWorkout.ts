// SPDX-License-Identifier: Apache-2.0
import type { WorkoutLibrary, WorkoutRepository } from '../../domain/ports';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err, type ID } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
/**
 * Reopen a stable ID, distinguishing an absent workout from a read failure. A library workout
 * that is not yet on this device is loaded and saved locally once, so it opens offline later.
 */
export const GetWorkout =
	(repo: WorkoutRepository, registry: SportRegistry = SPORTS, library?: WorkoutLibrary) =>
	async (id: ID) => {
		try {
			const local = await repo.get(id);
			if (local) return ok(describeWorkout(local, registry));
			if (!library || !id.startsWith('library:')) return err('Workout not found.');
			const loaded = await library.get(id);
			if (!loaded.ok) return err(`Cannot open library workout: ${loaded.error}`);
			if (!loaded.value) return err('Workout not found.');
			await repo.appendMissing([loaded.value]);
			return ok(describeWorkout(loaded.value, registry));
		} catch (error) {
			return err(`Cannot open workout: ${error}`);
		}
	};
