// SPDX-License-Identifier: Apache-2.0
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** Mean earth radius in metres, matching the outdoor distance helper's scale. */
const EARTH_RADIUS_M = 6_371_000;

/** Haversine surface distance in metres; elevation never enters path length. */
export function haversineMetres(a: LatLng, b: LatLng): number {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Local flat-earth metre offsets of a point relative to a segment start. */
function planarOffsets(p: LatLng, a: LatLng, latRad: number) {
	return {
		x: (p.lng - a.lng) * latRad * EARTH_RADIUS_M,
		y: (p.lat - a.lat) * latRad * EARTH_RADIUS_M
	};
}

/**
 * Distance from a point to the segment a-b in metres. The local tangent-plane
 * approximation is exact enough for the few metres between ~1 Hz fixes.
 */
export function pointToSegmentMetres(p: LatLng, a: LatLng, b: LatLng): number {
	const latRad = Math.cos((a.lat * Math.PI) / 180) * (Math.PI / 180);
	const seg = planarOffsets(b, a, latRad);
	const point = planarOffsets(p, a, latRad);
	const lengthSq = seg.x * seg.x + seg.y * seg.y;
	if (lengthSq === 0) return haversineMetres(p, a);
	const t = Math.max(0, Math.min(1, (point.x * seg.x + point.y * seg.y) / lengthSq));
	return Math.hypot(point.x - t * seg.x, point.y - t * seg.y);
}

/** Shortest distance from a point to a polyline's path in metres, not to its vertices. */
export function pointToPolylineMetres(point: LatLng, polyline: readonly LatLng[]): number {
	if (polyline.length === 0) return Infinity;
	if (polyline.length === 1) return haversineMetres(point, polyline[0]);
	let best = Infinity;
	for (let i = 1; i < polyline.length; i++) {
		best = Math.min(best, pointToSegmentMetres(point, polyline[i - 1], polyline[i]));
	}
	return best;
}
