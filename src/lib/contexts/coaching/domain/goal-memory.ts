// SPDX-License-Identifier: Apache-2.0
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	GoalHistoryEntry,
	GoalHistoryReader,
	GoalRoad,
	GoalRouteReader,
	GoalWorkoutCatalog,
	GoalWorkoutReference,
	PastLongRide
} from './goal-ports';

/**
 * In-memory fakes for goal-based coaching ports (GB 1.1).
 * Every port needs an in-memory fake; production adapters live in infrastructure/acl/.
 */

/** In-memory fake for the rolling 56-day goal history reader. */
export class MemoryGoalHistoryReader implements GoalHistoryReader {
	private entries: readonly GoalHistoryEntry[] = [];

	constructor(entries: readonly GoalHistoryEntry[] = []) {
		this.entries = entries;
	}

	/** Give other history to the test. */
	setEntries(entries: readonly GoalHistoryEntry[]): void {
		this.entries = entries;
	}

	/** Read the history. */
	async get(_timeZone: string, _asOfDay: string): Promise<Result<readonly GoalHistoryEntry[]>> {
		return ok(structuredClone(this.entries));
	}
}

/** In-memory fake for the goal workout catalog. */
export class MemoryGoalWorkoutCatalog implements GoalWorkoutCatalog {
	private workouts: readonly GoalWorkoutReference[] = [];

	constructor(workouts: readonly GoalWorkoutReference[] = []) {
		this.workouts = workouts;
	}

	/** Give other workouts to the test. */
	setWorkouts(workouts: readonly GoalWorkoutReference[]): void {
		this.workouts = workouts;
	}

	/** Read the workouts. */
	async list(): Promise<Result<readonly GoalWorkoutReference[]>> {
		return ok(structuredClone(this.workouts));
	}
}

/** In-memory fake for the routes and past rides behind a route goal. */
export class MemoryGoalRouteReader implements GoalRouteReader {
	/** How often the road of a past ride was read, for a test to check. */
	reads = 0;

	constructor(
		/** What the fake holds; a test may change it afterwards. */
		readonly stored: {
			/** The saved routes, by id. */
			roads: Readonly<Record<ID, GoalRoad>>;
			/** The athlete today. */
			rider: Readonly<{ ftpWatts: number | null; riderKg: number | null; bikeKg: number }>;
			/** Past rides, newest first; one without points has no measured heights. */
			rides: readonly (PastLongRide & Readonly<{ points?: readonly ProfilePoint[] }>)[];
		}
	) {}

	/** The road of a saved route. */
	async road(routeId: ID): Promise<Result<GoalRoad>> {
		const road = this.stored.roads[routeId];
		return road ? ok(road) : err('This route is no longer stored.');
	}

	/** The athlete today. */
	async rider() {
		return ok(this.stored.rider);
	}

	/** The long rides of the past. */
	async longRides(leastMinutes: number): Promise<Result<readonly PastLongRide[]>> {
		return ok(this.stored.rides.filter((ride) => ride.movingMinutes >= leastMinutes));
	}

	/** The road of one past ride. */
	async ridden(activityId: ID): Promise<Result<readonly ProfilePoint[]>> {
		this.reads++;
		const points = this.stored.rides.find((ride) => ride.id === activityId)?.points;
		return points ? ok(points) : err('This activity has no measured elevation to ride.');
	}
}
