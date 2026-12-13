// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		FitnessUpdated: { id: ID };
		WellnessCheckedIn: { id: ID; at: number };
		RecordingCoverageDeclared: { since: number | null; at: number };
		SessionEffortRated: { id: ID; sessionRpe: number | null };
		/** Thresholds of this sport may differ for activities on or after `from` (UTC midnight). */
		ThresholdsChanged: { sport: SportId; from: number };
		/** One background analysis job finished, succeeded or not. */
		AnalysisProgress: { done: number; remaining: number };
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
