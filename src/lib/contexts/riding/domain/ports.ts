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
 * One device-local, on/off cockpit choice: countdown beeps before each step change, or keeping
 * the screen on. A display setting, not training data, so it stays out of backups and the
 * local erase clears it. Never chosen reads as null.
 */
export interface CockpitChoiceStore {
	read(): Result<boolean | null>;
	write(on: boolean): Result<void>;
}

/** A held screen wake lock; release is idempotent. */
export type ScreenWakeHold = Readonly<{ release(): void }>;

/**
 * Keep the display on during a ride, only after the rider opted in. The browser drops the
 * lock whenever the page is hidden; the hold takes it again when the page is visible, and
 * reports a failure to do so instead of throwing.
 */
export interface ScreenWakeGateway {
	hold(report: (message: string) => void): Promise<Result<ScreenWakeHold>>;
}
