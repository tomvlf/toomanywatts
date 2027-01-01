// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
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
	/** This row fills an authored planning slot while its real duration is unknown. */
	planningSlot?: 'css-test';
}>;

/** A saved route as the coach needs it: how long, how high and how steep, without a place on the map. */
export type GoalRoad = Readonly<{
	/** Its name; null when it has none. */
	name: string | null;
	/** Its length, in metres. */
	lengthM: number;
	/** The metres it climbs. */
	climbedM: number;
	/** The height along the road. */
	points: readonly ProfilePoint[];
}>;

/** One long outside ride of the past, with what the athlete could do and weighed on that day. */
export type PastLongRide = Readonly<{
	/** The activity. */
	id: ID;
	/** The time in motion, in minutes. */
	movingMinutes: number;
	/** The FTP in effect that day, in watts. */
	ftpWatts: number;
	/** Body weight that day, in kilograms; today's when none was known then. */
	riderKg: number;
}>;

/** Everything the coach asks about a route before it can be a goal. Production: acl/goal-route-reader.ts. */
export interface GoalRouteReader {
	/** The road of a saved route; an error when it is gone or has no heights. */
	road(routeId: ID): Promise<Result<GoalRoad>>;
	/** The athlete as they are today; null for what they never entered. */
	rider(): Promise<
		Result<Readonly<{ ftpWatts: number | null; riderKg: number | null; bikeKg: number }>>
	>;
	/** Outside rides of at least this many minutes with a known FTP, newest first. */
	longRides(leastMinutes: number): Promise<Result<readonly PastLongRide[]>>;
	/** The road of one past ride; an error when it has no measured heights. */
	ridden(activityId: ID): Promise<Result<readonly ProfilePoint[]>>;
}
