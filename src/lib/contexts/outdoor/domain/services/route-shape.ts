// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws a planned route in few numbers: its height at even places and the metres climbed up to
 * each of them. The Routes page needs no more to draw every route and to count a part of one.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { Route } from '../model';
import { CLIMB_THRESHOLD_M } from './rollup';
import { routeLength, routeProfile, type ProfilePoint } from './route-profile';

/** In how many equal steps a route is drawn: more than a phone has room for. */
export const SHAPE_STEPS = 200;

/** A route's hills at `SHAPE_STEPS + 1` places, evenly spread from start to finish. */
export type RouteShape = Readonly<{
	/** Height above the sea at each place, in metres. */
	heights: readonly number[];
	/** Metres climbed from the start up to each place. */
	climbed: readonly number[];
}>;

/** A route as a list shows it. */
export type RouteSummary = Readonly<{
	/** The unique name of the route. */
	id: ID;
	/** The name on screen; null when it has none. */
	name: string | null;
	/** Length in metres. */
	lengthM: number;
	/** Its hills; null when the file has no heights, so it cannot be ridden indoors. */
	shape: RouteShape | null;
}>;

/**
 * Metres climbed up to every point of a height profile. A rise counts from 2 m on, as on a recorded ride:
 * smaller ones are mostly noise in the file, and on a long flat road they would add up to a mountain.
 */
export function climbedAlong(points: readonly ProfilePoint[]): number[] {
	let total = 0;
	/** The lowest height since the last counted rise or, while rising, the last counted height. */
	let base = points[0]?.alt ?? 0;
	let rising = false;
	return points.map(({ alt }) => {
		if (alt - base >= (rising ? 0 : CLIMB_THRESHOLD_M)) {
			total += alt - base;
			base = alt;
			rising = true;
		} else if (!rising || base - alt >= CLIMB_THRESHOLD_M) {
			base = Math.min(base, alt);
			rising = false;
		}
		return total;
	});
}

/** Sum up one stored route for a list. A route without heights keeps its length and says so with null. */
export function summarizeRoute(route: Route): RouteSummary {
	const profile = routeProfile(route);
	const { id, name } = route;
	if (!profile.ok) return { id, name, lengthM: routeLength(route), shape: null };
	const { points, lengthM } = profile.value;
	const climbed = climbedAlong(points);
	/** The point of the profile nearest to a step of the drawing. */
	const nearest = (step: number) => Math.round((step / SHAPE_STEPS) * (points.length - 1));
	const places = Array.from({ length: SHAPE_STEPS + 1 }, (_, step) => nearest(step));
	return {
		id,
		name,
		lengthM,
		shape: {
			heights: places.map((at) => points[at]!.alt),
			climbed: places.map((at) => climbed[at]!)
		}
	};
}

/** Whole metres climbed between two distances from the start; null without heights. */
export function climbedBetween(
	{ lengthM, shape }: Pick<RouteSummary, 'lengthM' | 'shape'>,
	fromM: number,
	toM: number
): number | null {
	if (!shape || !(lengthM > 0)) return null;
	/** Metres climbed up to a distance, evenly between the two places around it. */
	const upTo = (metres: number) => {
		const place = Math.min(1, Math.max(0, metres / lengthM)) * SHAPE_STEPS;
		const before = Math.floor(place);
		const low = shape.climbed[before]!;
		const high = shape.climbed[Math.min(SHAPE_STEPS, before + 1)]!;
		return low + (high - low) * (place - before);
	};
	return Math.round(Math.max(0, upTo(toM) - upTo(fromM)));
}
