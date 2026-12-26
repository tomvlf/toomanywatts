// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about GPS recordings, routes and imports.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** A recording began. */
		TrackStarted: { id: ID };
		/** New positions were added. */
		TrackSegmentBuffered: { id: ID };
		/** The recording was paused. */
		TrackPaused: { id: ID };
		/** The recording goes on. */
		TrackResumed: { id: ID };
		/** The recording was stored. */
		TrackSaved: { id: ID };
		/** A route was added. */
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
			/** How many were stored. */
			imported: number;
			/** Stored before, detected by (startedAt, sport); a subset of the skipped count. */
			duplicates: number;
			/** How many were left out. */
			skipped: number;
			/** How many failed. */
			failed: number;
			/**
			 * Every stored activity with its 20-minute best (null without one), so
			 * thresholds can be estimated before the analysis queue resumes.
			 */
			efforts: readonly {
				/** The stored activity. */
				recordingId: ID;
				sport: SportId;
				/** Its start, in Unix milliseconds. */
				startedAt: number;
				/** The best average power over 20 minutes. */
				twentyMinuteWatts: number | null;
			}[];
		};
	}
}
