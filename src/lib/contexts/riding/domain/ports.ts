// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';

export type { ClockPort } from '$lib/shared-kernel/types';

export interface RideSessionRepository {
	/** Save once; an identical retry succeeds, but conflicting data for an ID fails. */
	save(session: RideSession): Promise<Result<void>>;
}
