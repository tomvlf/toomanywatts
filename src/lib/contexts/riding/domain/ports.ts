// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';

export type { ClockPort } from '$lib/shared-kernel/types';

export interface RideSessionRepository {
	/** Save once; an identical retry succeeds, but conflicting data for an ID fails. */
	save(session: RideSession): Promise<Result<void>>;
}

/** Find the session that produced a recording; null when none is stored (an import). */
export interface RideSessionReader {
	forRecording(recordingId: ID): Promise<Result<RideSession | null>>;
	/** Every stored session that ran this workout, in no particular order. */
	withWorkout(workoutId: ID): Promise<Result<RideSession[]>>;
}

/**
 * Device-local cockpit preference: countdown beeps before each step change. A display
 * setting, not training data, so it stays out of backups and the local erase clears it.
 * Never chosen reads as null.
 */
export interface CuePreferenceStore {
	read(): Result<boolean | null>;
	write(beep: boolean): Result<void>;
}
