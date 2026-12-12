import type { Reader } from '$lib/shared-kernel/types';
import type { Workout } from './model';
export type WorkoutReader = Reader<Workout>;
export interface WorkoutRepository extends WorkoutReader {
	appendMissing(rows: readonly Workout[]): Promise<void>;
}
