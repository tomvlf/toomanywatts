import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		RideStarted: { id: ID };
		RideModeSelected: { id: ID };
		IntervalCompleted: { id: ID };
		SessionSaved: { id: ID; trackId?: ID };
	}
}
