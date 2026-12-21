// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';

/**
 * Goal-based coaching ports (GB 1.1 / GB 2.2).
 *
 * Every port needs an in-memory fake. Production adapters live in
 * infrastructure/acl/ and consume only public application query contracts
 * from sibling contexts; never a sibling's internals.
 */

/**
 * Rolling 56-day goal history from Analysis. Separate from the 28-day
 * PlanningHistoryReader used by legacy planning. Production:
 * acl/analysis-goal-history-reader.ts over Analysis's public query.
 *
 * Missing values stay null; unknown durations are not zero-filled.
 * Simulated and undated activities are excluded by the Analysis query.
 */
export interface GoalHistoryReader {
	/**
	 * Read the rolling 56-local-day history ending at the assessment day.
	 * Returns per-sport aggregated capacity. An absent sport has no entry,
	 * never a zeroed one; storage failures stay errors.
	 */
	get(timeZone: string, asOfDay: string): Promise<Result<readonly GoalHistoryEntry[]>>;
}

/** One sport's aggregated history over the 56-day window. */
export type GoalHistoryEntry = Readonly<{
	sport: SportId;
	loadMethod: LoadStrategy;
	/** Weeks with at least one activity in the window. */
	activeWeeks: number;
	weeklyMinutes: number | null;
	weeklyTss: number | null;
	longestSessionMinutes: number | null;
	/** Longest session matching the goal's surface/terrain specificity. */
	goalSpecificMinutes: number | null;
	elevationM: number | null;
	intensityMinutes: number | null;
}>;

/**
 * Workout catalog for goal-based planning. Extends the legacy WorkoutCatalog
 * with goal-specificity metadata. Production: acl/goal-workout-catalog-reader.ts.
 */
export interface GoalWorkoutCatalog {
	/**
	 * Supply whole-workout candidates with surface/terrain/elevation metadata.
	 * Coaching stores no inline workout steps; selection uses stable IDs only.
	 */
	list(): Promise<Result<readonly GoalWorkoutReference[]>>;
}

/** A workout reference with goal-specificity metadata supplied through a port. */
export type GoalWorkoutReference = Readonly<{
	id: ID;
	sport: SportId;
	minutes: number;
	intensity: 'easy' | 'hard';
	estimatedTss: number | null;
	surface: 'road' | 'gravel' | 'mtb' | null;
	terrain: 'flat' | 'rolling' | 'mountain' | null;
	elevationM: number | null;
	/** Scalable duration variants with stable IDs; null when not scalable. */
	scalableMinutes?: readonly number[];
}>;
