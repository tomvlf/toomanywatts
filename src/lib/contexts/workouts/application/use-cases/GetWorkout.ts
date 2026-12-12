// SPDX-License-Identifier: Apache-2.0
import type { WorkoutReader } from '../../domain/ports';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err, type ID } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
/** Reopen a stable library ID, distinguishing an absent local workout from a read failure. */
export const GetWorkout =
	(repo: WorkoutReader, registry: SportRegistry = SPORTS) =>
	async (id: ID) => {
		try {
			const workout = await repo.get(id);
			return workout ? ok(describeWorkout(workout, registry)) : err('Workout not found.');
		} catch (error) {
			return err(`Cannot open workout: ${error}`);
		}
	};
