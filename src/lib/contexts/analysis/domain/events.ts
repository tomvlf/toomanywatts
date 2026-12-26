// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		FitnessUpdated: { id: ID };
		WellnessCheckedIn: { id: ID; at: number };
		/** Overnight readings of these local days were stored or changed. */
		MorningReadingsRecorded: { days: readonly string[]; at: number };
		RecordingCoverageDeclared: { since: number | null; at: number };
		SessionEffortRated: { id: ID; sessionRpe: number | null };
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
			analyzed: number;
			/** Recordings among the analyzed jobs; only these can change training load. */
			recordings: number;
			failed: number;
			remaining: number;
			error: string | null;
		};
	}
}
