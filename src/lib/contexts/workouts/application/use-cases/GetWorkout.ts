import type { WorkoutReader } from '../../domain/ports';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err, type ID } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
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
