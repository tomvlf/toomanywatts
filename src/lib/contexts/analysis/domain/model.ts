import type { ID } from '$lib/shared-kernel/types';

export type Recording = Readonly<{
	id: ID;
	trackId?: ID;
	recordedAt?: number | null;
	plannedSessionId?: ID | null;
	durationMinutes?: number | null;
	tss?: number | null;
	zoneMinutesTotal?: number | null;
	z1z2Minutes?: number | null;
	z4plusMinutes?: number | null;
	z5plusMinutes?: number | null;
	sessionRpe?: number | null;
}>;
