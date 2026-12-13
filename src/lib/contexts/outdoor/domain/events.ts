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
		/** One import run begins; every decoded entry is counted, also the refused ones. */
		ImportStarted: { total: number };
		/** One decoded entry was stored, skipped or failed; emitted after each entry. */
		ImportProgress: { done: number; total: number };
		/** Import ended with the honest counts; reasons travel on the use case result. */
		ImportFinished: {
			imported: number;
			/** Stored before, detected by (startedAt, sport); a subset of the skipped count. */
			duplicates: number;
			skipped: number;
			failed: number;
		};
	}
}
