// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about the link with Intervals.icu.
 */

declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** The athlete saved a key that Intervals.icu accepted for this athlete. */
		IntervalsConnected: { athleteId: string };
		/** The key and connection settings left this browser. Imported history stays. */
		IntervalsDisconnected: Record<string, never>;
		/** Intervals.icu holds this local activity now (new, or a file it already had). */
		IntervalsActivityUploaded: { activityId: string; remoteId: string | null };
		/** The Intervals.icu calendar stretch was fetched again; shown read-only. */
		IntervalsPlannedRefreshed: { oldest: string; newest: string; count: number };
		/** An import run stopped: finished, interrupted or failed. Counts cover this run only. */
		IntervalsHistoryImported: { imported: number; through: string | null; complete: boolean };
		/** A background sync finished without a failure. */
		IntervalsSynced: { imported: number; uploaded: number; plannedWorkouts: number };
		/** The coach's plan was pushed to the Intervals.icu calendar. */
		IntervalsPlanSynced: { pushed: number; deleted: number; skipped: readonly string[] };
		/** A coach plan was imported from the Intervals.icu calendar onto this device. */
		IntervalsPlanImported: { planId: string; sessions: number; skipped: readonly string[] };
	}
}
export {};
