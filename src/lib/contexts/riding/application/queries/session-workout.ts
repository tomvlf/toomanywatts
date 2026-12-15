// SPDX-License-Identifier: Apache-2.0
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
