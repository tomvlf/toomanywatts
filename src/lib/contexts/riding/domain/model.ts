import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';

export type RideSession = Readonly<{
	id: ID;
	sport?: SportId;
	recordingId: ID;
	mode: 'indoor' | 'outdoor';
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
}>;
