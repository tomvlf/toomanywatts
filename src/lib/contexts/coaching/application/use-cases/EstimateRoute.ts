// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out what one of the athlete's own routes asks of them, so that it can be the goal of a
 * plan. Nothing is saved here: the answer goes into the plan when the athlete makes it their goal.
 */

import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { GoalRoute } from '../../domain/goal-model';
import type { GoalRoad, GoalRouteReader, PastLongRide } from '../../domain/goal-ports';
import {
	LONG_RIDE_MINUTES,
	OWN_RIDES,
	ownPace,
	routeMinutes,
	routeRequirement
} from '../../domain/services/route-goal';

/** At most this many past rides are opened, so a long history without heights cannot keep a phone busy. */
const RIDES_TRIED = 20;

/** What the athlete never entered, without which no time can be estimated. */
export type MissingForRoute = 'ftp' | 'weight';

/** What the coach can say about a route. */
export type RouteEstimate = Readonly<{
	/** The route itself, for the screen. */
	road: Omit<GoalRoad, 'points'>;
	/** The goal, ready to put in a plan; null while something is missing. */
	goal: GoalRoute | null;
	/** What the athlete still has to enter. */
	missing: readonly MissingForRoute[];
}>;

/**
 * Estimates the time on a route and the training it asks. The plain estimate is corrected with how long
 * the athlete's own last long rides took, compared with the same estimate for those roads.
 */
export function EstimateRoute(reader: GoalRouteReader) {
	/**
	 * Past rides that were already worked out, so choosing another route costs no second reading. The key
	 * holds everything the answer depends on; null means the ride has no heights.
	 */
	const known = new Map<string, number | null>();

	/** How much longer one past ride took than its plain estimate; null when that cannot be said. */
	async function ratioOf(ride: PastLongRide, bikeKg: number): Promise<number | null> {
		const key = [ride.id, ride.movingMinutes, ride.ftpWatts, ride.riderKg, bikeKg].join('|');
		const before = known.get(key);
		if (before !== undefined) return before;
		const points = await reader.ridden(ride.id);
		const minutes = points.ok ? routeMinutes(points.value, { ...ride, bikeKg }) : points;
		const ratio = minutes.ok && minutes.value > 0 ? ride.movingMinutes / minutes.value : null;
		known.set(key, ratio);
		return ratio;
	}

	return async (routeId: ID): Promise<Result<RouteEstimate>> => {
		const [stored, today] = await Promise.all([reader.road(routeId), reader.rider()]);
		if (!stored.ok) return stored;
		if (!today.ok) return today;
		const { points, ...road } = stored.value;
		const { ftpWatts, riderKg, bikeKg } = today.value;
		if (ftpWatts === null || riderKg === null)
			return ok({
				road,
				goal: null,
				missing: [
					...(ftpWatts === null ? ['ftp' as const] : []),
					...(riderKg === null ? ['weight' as const] : [])
				]
			});
		const plain = routeMinutes(points, { ftpWatts, riderKg, bikeKg });
		if (!plain.ok) return plain;

		const rides = await reader.longRides(LONG_RIDE_MINUTES);
		if (!rides.ok) return rides;
		const ratios: number[] = [];
		// One ride at a time: each is a whole GPS track, and the screen has to stay quick.
		for (const ride of rides.value.slice(0, RIDES_TRIED)) {
			if (ratios.length === OWN_RIDES) break;
			const ratio = await ratioOf(ride, bikeKg);
			if (ratio !== null) ratios.push(ratio);
		}
		const estimatedMinutes = Math.round(plain.value * ownPace(ratios));
		return ok({
			road,
			goal: { routeId, ...road, estimatedMinutes, required: routeRequirement(estimatedMinutes) },
			missing: []
		});
	};
}
