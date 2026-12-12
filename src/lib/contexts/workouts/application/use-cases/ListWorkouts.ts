import type { WorkoutReader } from '../../domain/ports';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
export const ListWorkouts =
	(repo: WorkoutReader, registry: SportRegistry = SPORTS) =>
	async () => {
		try {
			return ok((await repo.list()).map((item) => describeWorkout(item, registry)));
		} catch (error) {
			return err(`Cannot load workouts: ${error}`);
		}
	};
