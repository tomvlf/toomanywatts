import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		TrackStarted: { id: ID };
		TrackSegmentBuffered: { id: ID };
		TrackSaved: { id: ID };
		RouteImported: { id: ID };
	}
}
