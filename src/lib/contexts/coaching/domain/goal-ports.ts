// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { TrainingEmphasis } from './model';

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
	/** The sport. */
	sport: SportId;
	/** How the load was measured. */
	loadMethod: LoadStrategy;
	/** Weeks with at least one activity in the window. */
	activeWeeks: number;
	/** Minutes in a week; null when unknown. */
	weeklyMinutes: number | null;
	/** Training load in a week; null when unknown. */
	weeklyTss: number | null;
	/** The longest session in minutes; null when unknown. */
	longestSessionMinutes: number | null;
	/** Hard minutes in a week; null when unknown. */
	intensityMinutes: number | null;
}>;

/**
 * Workout catalog for goal-based planning. Extends the legacy WorkoutCatalog
 * with scalable duration variants. Production: acl/goal-workout-catalog-reader.ts.
 */
export interface GoalWorkoutCatalog {
	/**
	 * Supply whole-workout candidates. Coaching stores no inline workout steps;
	 * selection uses stable IDs only.
	 */
	list(): Promise<Result<readonly GoalWorkoutReference[]>>;
}

/** A workout reference with scalable duration variants supplied through a port. */
export type GoalWorkoutReference = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The sport. */
	sport: SportId;
	/** How long it takes, in minutes. */
	minutes: number;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The training load; null when unknown. */
	estimatedTss: number | null;
	/** What the workout trains; null or absent for workouts without calibration. */
	emphasis?: TrainingEmphasis | null;
	/** How the load was estimated; absent keeps it out of load comparisons outside cycling. */
	loadMethod?: LoadStrategy;
	/** Scalable duration variants with stable IDs; null when not scalable. */
	scalableMinutes?: readonly number[];
}>;
