import type { ID } from '$lib/shared-kernel/types';
export type SessionSavedEvent = Readonly<{
	id: ID;
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
}>;

declare module '$lib/shared-kernel/events' {
	interface EventMap {
		RideStarted: { id: ID };
		RideModeSelected: { id: ID };
		IntervalCompleted: { id: ID };
		SessionSaved: SessionSavedEvent;
	}
}
