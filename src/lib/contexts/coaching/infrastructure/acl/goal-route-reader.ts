// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the coach about a route and about the athlete who will ride it. The route comes from the
 * saved routes, the athlete and their past rides from the analysis, the bike from the ride settings.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { ActivityRideProfile } from '$lib/contexts/analysis/application/queries/activity-ride-profile';
import type { LongRide } from '$lib/contexts/analysis/application/queries/long-rides';
import { climbedAlong, type RouteProfile } from '$lib/contexts/outdoor/application/dto';
import type { GoalRouteReader } from '../../domain/goal-ports';

/** Where each answer comes from; every one is a public query of another part of the app. */
type Sources = Readonly<{
	/** The road of a saved route. */
	routeProfile: (id: ID) => Promise<Result<RouteProfile>>;
	/** The road of a past ride. */
	activityProfile: (id: ID) => Promise<Result<ActivityRideProfile>>;
	/** The long outside rides of the past. */
	longRides: (leastMinutes: number) => Promise<Result<readonly LongRide[]>>;
	/** The cycling FTP in effect now, in watts; null when unknown. */
	ftp: () => Promise<Result<number | null>>;
	/** The body weight now, in kilograms; null when never entered. */
	bodyWeight: () => Promise<Result<number | null>>;
	/** The weight of the bike, in kilograms. */
	bikeWeight: () => Promise<Result<number>>;
}>;

/** The coach's view of routes and past rides. The points it hands over hold heights, never places. */
export const goalRouteReader = (sources: Sources): GoalRouteReader => ({
	/** The road of a saved route. */
	async road(routeId) {
		const route = await sources.routeProfile(routeId);
		if (!route.ok) return route;
		const { name, lengthM, points } = route.value;
		return ok({
			name: name?.trim() || null,
			lengthM,
			climbedM: Math.round(climbedAlong(points).at(-1) ?? 0),
			points
		});
	},
	/** The athlete today. */
	async rider() {
		const [ftp, weight, bike] = await Promise.all([
			sources.ftp(),
			sources.bodyWeight(),
			sources.bikeWeight()
		]);
		if (!ftp.ok) return err(`Cannot read your FTP: ${ftp.error}`);
		if (!weight.ok) return weight;
		if (!bike.ok) return bike;
		return ok({ ftpWatts: ftp.value, riderKg: weight.value, bikeKg: bike.value });
	},
	/** The long rides, each with a weight: without one of that day, today's counts. */
	async longRides(leastMinutes) {
		const [rides, weight] = await Promise.all([
			sources.longRides(leastMinutes),
			sources.bodyWeight()
		]);
		if (!rides.ok) return rides;
		if (!weight.ok) return weight;
		return ok(
			rides.value.flatMap((ride) => {
				const riderKg = ride.riderKg ?? weight.value;
				return riderKg === null ? [] : [{ ...ride, riderKg }];
			})
		);
	},
	/** The road of one past ride. */
	async ridden(activityId) {
		const ride = await sources.activityProfile(activityId);
		return ride.ok ? ok(ride.value.points) : ride;
	}
});
