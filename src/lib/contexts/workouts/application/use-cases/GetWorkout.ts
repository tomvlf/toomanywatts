import type { WorkoutRepository } from '../../domain/ports';
import { ok, err, type ID } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
export const GetWorkout = (repo: WorkoutRepository) => async (id: ID) => {
	try {
		const workout = await repo.get(id);
		return workout ? ok(describeWorkout(workout)) : err('Workout not found.');
	} catch (error) {
		return err(`Cannot open workout: ${error}`);
	}
};
