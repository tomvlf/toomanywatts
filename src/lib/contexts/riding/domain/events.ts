// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about rides.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { CourseSource } from './course-ride';

/** The recording ID connects subscribers to measured data without copying samples into the bus. */
export type SessionSavedEvent = Readonly<{
	/** The unique name of the ride. */
	id: ID;
	/** Its GPS track, when there is one. */
	trackId?: ID;
	/** The plan it belongs to, when there is one. */
	planId?: ID;
	/** The planned session it was, when there is one. */
	plannedSessionId?: ID;
	/** The road an indoor ride followed, by ID only. */
	course?: Pick<CourseSource, 'kind' | 'id'>;
}>;

declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** A ride began. */
		RideStarted: { id: ID };
		/** The ride stopped: saved, discarded or failed to start. */
		RideEnded: { id: ID };
		/** A ride was stored. */
		SessionSaved: SessionSavedEvent;
	}
}
