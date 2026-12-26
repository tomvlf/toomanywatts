// SPDX-License-Identifier: Apache-2.0
/**
 * @file Distance between two GPS positions. Everything that measures how far someone rode starts here.
 */

import type { LatLng } from './value-objects';

/** Mean earth radius in metres. */
export const EARTH_RADIUS_M = 6_371_000;

/** Haversine surface distance in metres. Elevation belongs in the numerator of grade only. */
export function haversineMetres(a: LatLng, b: LatLng): number {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
