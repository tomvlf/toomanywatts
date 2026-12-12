import type { ID } from '$lib/shared-kernel/types';

export type RideSession = Readonly<{
	id: ID;
	recordingId: ID;
	mode: 'indoor' | 'outdoor';
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
}>;
