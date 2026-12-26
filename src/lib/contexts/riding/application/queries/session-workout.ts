// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which workout did this ride follow?".
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RideSessionReader } from '../../domain/ports';
import type { WorkoutRecord } from '../../domain/workout-run';

/**
 * The workout a recording's ride followed, for its activity page. Null when the recording
 * has no stored session (an import) or its session ran no workout; unreadable storage is
 * an error, never an empty result.
 */
export const readSessionWorkout =
	(reader: RideSessionReader) =>
	async (recordingId: ID): Promise<Result<WorkoutRecord | null>> => {
		try {
			const session = await reader.forRecording(recordingId);
			if (!session.ok) return session;
			return ok(session.value?.workout ?? null);
		} catch (error) {
			return err(`Cannot read the workout of this ride: ${String(error)}`);
		}
	};

/** One stored ride of a workout: the recording it produced and what the workout logged. */
export type WorkoutRide = Readonly<{ recordingId: ID; workout: WorkoutRecord }>;

/**
 * Every stored ride that ran a workout, so the activity page can compare with earlier ones.
 * Analysis decides which of them came earlier; riding does not keep recording dates.
 */
export const readWorkoutRides =
	(reader: RideSessionReader) =>
	async (workoutId: ID): Promise<Result<WorkoutRide[]>> => {
		try {
			const sessions = await reader.withWorkout(workoutId);
			if (!sessions.ok) return sessions;
			return ok(
				sessions.value.flatMap((session) =>
					session.workout ? [{ recordingId: session.recordingId, workout: session.workout }] : []
				)
			);
		} catch (error) {
			return err(`Cannot read the earlier rides of this workout: ${String(error)}`);
		}
	};

/** Which workouts were ridden, as { recordingId, workoutId } pairs. For the Recent list. */
export const readWorkoutSessions =
	(reader: RideSessionReader) =>
	async (): Promise<Result<readonly { recordingId: ID; workoutId: ID }[]>> => {
		try {
			return await reader.workoutSessions();
		} catch (error) {
			return err(`Cannot read the recent workouts: ${String(error)}`);
		}
	};
