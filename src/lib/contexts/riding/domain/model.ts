// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';

/** Execution identity across sports. Analysis owns measurements and Outdoor owns any GPS path. */
export type RideSession = Readonly<{
	id: ID;
	sport?: SportId;
	recordingId: ID;
	mode: 'indoor' | 'outdoor';
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
}>;
