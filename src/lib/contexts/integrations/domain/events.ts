// SPDX-License-Identifier: Apache-2.0
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		/** The athlete saved a key that Intervals.icu accepted for this athlete. */
		IntervalsConnected: { athleteId: string };
		/** The key and connection settings left this browser. Imported history stays. */
		IntervalsDisconnected: Record<string, never>;
		/** Intervals.icu holds this local activity now (new, or a file it already had). */
		IntervalsActivityUploaded: { activityId: string; remoteId: string | null };
		/** An import run stopped: finished, interrupted or failed. Counts cover this run only. */
		/** The Intervals.icu calendar stretch was fetched again; shown read-only. */
		IntervalsPlannedRefreshed: { oldest: string; newest: string; count: number };
		IntervalsHistoryImported: { imported: number; through: string | null; complete: boolean };
		/** A background sync finished without a failure. */
		IntervalsSynced: { imported: number; uploaded: number; plannedWorkouts: number };
	}
}
export {};
