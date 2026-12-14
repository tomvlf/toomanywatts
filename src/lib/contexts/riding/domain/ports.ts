// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';

export type { ClockPort } from '$lib/shared-kernel/types';

export interface RideSessionRepository {
	/** Save once; an identical retry succeeds, but conflicting data for an ID fails. */
	save(session: RideSession): Promise<Result<void>>;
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
