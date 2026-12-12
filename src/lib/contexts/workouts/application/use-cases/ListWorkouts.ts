import type { WorkoutRepository } from '../../domain/ports';
import { ok, err } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
export const ListWorkouts = (repo: WorkoutRepository) => async () => {
	try {
		return ok((await repo.list()).map(describeWorkout));
	} catch (error) {
		return err(`Cannot load workouts: ${error}`);
	}
};
