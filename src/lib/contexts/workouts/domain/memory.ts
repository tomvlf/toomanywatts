import { memoryReader } from '$lib/shared-kernel/types';
import type { Workout } from './model';
import type { WorkoutRepository } from './ports';

export function memoryWorkouts(seed: readonly Workout[] = []): WorkoutRepository {
	const items = [...seed];
	return {
		...memoryReader(items),
		async appendMissing(rows) {
			for (const row of rows) if (!items.some((item) => item.id === row.id)) items.push(row);
		}
	};
}
