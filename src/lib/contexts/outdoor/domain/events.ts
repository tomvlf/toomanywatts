// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		TrackStarted: { id: ID };
		TrackSegmentBuffered: { id: ID };
		TrackPaused: { id: ID };
		TrackResumed: { id: ID };
		TrackSaved: { id: ID };
		RouteImported: { id: ID };
	}
}
