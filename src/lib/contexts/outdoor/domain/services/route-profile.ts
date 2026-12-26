// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the hills of a route, so that an indoor trainer can imitate them.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import {
	resampleProfile,
	type MeasuredAltitude,
	type ProfilePoint
} from '$lib/shared-kernel/elevation-profile';
import type { Route } from '../model';
import { haversineMetres } from '$lib/shared-kernel/distance';

export type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';

/** A route as an indoor trainer rides it: distance-indexed altitude and smoothed grade. */
export type RouteProfile = Readonly<{
	/** The route. */
	routeId: ID;
	/** Its name; null when it has none. */
	name: string | null;
	/** Length in metres. */
	lengthM: number;
	/** Height and steepness every ten metres. */
	points: readonly ProfilePoint[];
}>;

/**
 * Resample a stored route for an indoor ride. Every point counts its distance, measured or
 * not, and so does the straight gap between segments; only measured altitudes shape the
 * profile. A route without two measured altitudes is refused, never ridden as flat.
 */
export function routeProfile(route: Route): Result<RouteProfile> {
	const measured: MeasuredAltitude[] = [];
	let d = 0;
	let previous: { lat: number; lng: number } | null = null;
	for (const segment of route.segments) {
		for (const point of segment) {
			if (previous) d += haversineMetres(previous, point);
			previous = point;
			if (point.alt !== null) measured.push({ d, alt: point.alt });
		}
	}
	const points = resampleProfile(measured, d);
	if (!points.ok)
		return err(
			measured.length < 2
				? 'This route has no elevation to ride.'
				: 'This route is too short to ride.'
		);
	return ok({
		routeId: route.id,
		name: route.name,
		lengthM: Math.round(d * 10) / 10,
		points: points.value
	});
}
