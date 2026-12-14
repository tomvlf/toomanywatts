// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		TrackStarted: { id: ID };
		TrackSegmentBuffered: { id: ID };
		TrackPaused: { id: ID };
		TrackResumed: { id: ID };
		TrackSaved: { id: ID };
		RouteImported: { id: ID };
		/**
		 * An archive's activity files are being decoded in the codec worker: rows decoded or
		 * refused so far, of all manifest rows. Throttled; emitted until storing starts.
		 */
		ImportDecoding: { done: number; total: number };
		/**
		 * Storing begins with the first decoded batch; the total counts every manifest row
		 * (one entry each), also the refused ones.
		 */
		ImportStarted: { total: number };
		/** One decoded entry was stored, skipped or failed; emitted after each entry's batch. */
		ImportProgress: { done: number; total: number };
		/** Import ended with the honest counts; reasons travel on the use case result. */
		ImportFinished: {
			imported: number;
			/** Stored before, detected by (startedAt, sport); a subset of the skipped count. */
			duplicates: number;
			skipped: number;
			failed: number;
			/**
			 * Every stored activity with its 20-minute best (null without one), so
			 * thresholds can be estimated before the analysis queue resumes.
			 */
			efforts: readonly {
				recordingId: ID;
				sport: SportId;
				startedAt: number;
				twentyMinuteWatts: number | null;
			}[];
		};
	}
}
