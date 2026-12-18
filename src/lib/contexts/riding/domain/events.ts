// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
/** The recording ID connects subscribers to measured data without copying samples into the bus. */
export type SessionSavedEvent = Readonly<{
	id: ID;
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
	/** The route or climb an indoor ride followed, by ID only. */
	course?: Readonly<{ kind: 'route' | 'climb'; id: ID }>;
}>;

declare module '$lib/shared-kernel/events' {
	interface EventMap {
		RideStarted: { id: ID };
		/** The ride stopped: saved, discarded or failed to start. */
		RideEnded: { id: ID };
		RideModeSelected: { id: ID };
		IntervalCompleted: { id: ID };
		SessionSaved: SessionSavedEvent;
	}
}
