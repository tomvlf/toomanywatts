// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages the analysis sends to the rest of the app.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** The athlete told how they feel today. */
		WellnessCheckedIn: { id: ID; at: number };
		/** Overnight readings of these local days were stored or changed. */
		MorningReadingsRecorded: { days: readonly string[]; at: number };
		/** The athlete said since when every activity is recorded. */
		RecordingCoverageDeclared: { since: number | null; at: number };
		/** The athlete told how hard an activity felt. */
		SessionEffortRated: { id: ID; sessionRpe: number | null };
		/** The athlete typed in a swim. */
		TypedSwimRecorded: {
			id: ID;
			at: number;
			planId?: ID;
			plannedSessionId?: ID;
		};
		/** An activity and its owned local data were deleted. */
		ActivityDeleted: { id: ID; at: number };
		/** Thresholds of this sport may differ for activities on or after `from` (UTC midnight). */
		ThresholdsChanged: { sport: SportId; from: number };
		/**
		 * Body weights changed, in this many dated entries, and nothing else did. Weight never
		 * changes load, so nothing is analyzed again; an open page rereads.
		 */
		WeightsChanged: { days: number };
		/**
		 * The estimated FTP history of a sport changed: how many entries were written or
		 * removed, and the FTP in effect now (null when none). Raised marks a single ride
		 * beating the FTP in effect on its day.
		 */
		FtpEstimated: { sport: SportId; changed: number; ftp: number | null; raised: boolean };
		/** One background analysis job finished, succeeded or not. */
		AnalysisProgress: { done: number; remaining: number };
		/** The background refresh rebuilt the heatmap of these sports; an open page rereads. */
		HeatmapRefreshed: { built: number };
		/** The queue ran out of pending work, was paused, or stopped on a storage error. */
		AnalysisQueueDrained: {
			/** How many pieces of work were done. */
			analyzed: number;
			/** Recordings among the analyzed jobs; only these can change training load. */
			recordings: number;
			/** How many failed. */
			failed: number;
			/** How many are still waiting. */
			remaining: number;
			/** What stopped the work; null when nothing did. */
			error: string | null;
		};
	}
}
