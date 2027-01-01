// SPDX-License-Identifier: Apache-2.0
/**
 * @file The way in for the rest of the app.
 */

export { register, workoutsRuntime } from './infrastructure/module';
import { workoutsRuntime } from './infrastructure/module';
import { SPORTS } from '$lib/shared-kernel/sports';
import { err, type ID, type Result } from '$lib/shared-kernel/types';
import { GetWorkoutProfile, type WorkoutProfileDto } from './application/queries/workout-profile';

/**
 * Page-facing profile lookup for the workouts routes. The composition root binds storage
 * through register(); before that the query fails closed instead of pretending a workout is
 * missing. FTP stays null until an athlete threshold exists to pass in.
 */
export const workoutProfile = async (
	workoutId: ID,
	ftp: number | null = null,
	paceSeconds: number | null = null
): Promise<Result<WorkoutProfileDto>> => {
	const runtime = workoutsRuntime();
	return runtime
		? GetWorkoutProfile(runtime.reader, SPORTS, runtime.library, { ftp, paceSeconds })(workoutId)
		: err('Workout storage is not ready yet.');
};
