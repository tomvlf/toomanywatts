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

const RADIANS = Math.PI / 180;

/**
 * Local flat-earth metre offsets of a point relative to a segment start. Only longitude
 * shrinks with latitude: a degree of latitude spans the same distance everywhere.
 */
function planarOffsets(p: LatLng, a: LatLng, lngScale: number) {
	return {
		x: (p.lng - a.lng) * lngScale * RADIANS * EARTH_RADIUS_M,
		y: (p.lat - a.lat) * RADIANS * EARTH_RADIUS_M
	};
}

/**
 * Distance from a point to the segment a-b in metres. The local tangent-plane
 * approximation is exact enough for the few metres between ~1 Hz fixes.
 */
export function pointToSegmentMetres(p: LatLng, a: LatLng, b: LatLng): number {
	const lngScale = Math.cos(a.lat * RADIANS);
	const seg = planarOffsets(b, a, lngScale);
	const point = planarOffsets(p, a, lngScale);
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

/** Metres per degree of latitude: the planar scale `pointToSegmentMetres` measures with. */
const METRES_PER_DEGREE = RADIANS * EARTH_RADIUS_M;
/** Margin over the planar bound, covering the haversine path of zero-length legs. */
const INDEX_SAFETY = 1.01;
/** A leg spanning more grid cells than this is checked for every point instead. */
const MAX_LEG_CELLS = 4096;

/** Distances from points to one polyline, checking only the legs that could be close. */
export type PathIndex = Readonly<{
	/**
	 * Distance in metres from the point to the indexed path. Exactly what
	 * `pointToPolylineMetres` returns whenever that is within the index's reach; otherwise
	 * some value beyond the reach (often Infinity), which is all a threshold test needs.
	 */
	distanceWithin(point: LatLng): number;
}>;

/**
 * Index a polyline's legs on a grid so that a distance query checks only the legs whose
 * bounding box, widened by `reachM`, holds the point. The closest point of a leg within
 * `reachM` lies inside that widened box, so no leg that could be within reach is skipped
 * and the result stays exact; a long path costs a few legs per query instead of all.
 */
export function indexPath(polyline: readonly LatLng[], reachM: number): PathIndex {
	const legs: [LatLng, LatLng][] = [];
	if (polyline.length === 1) legs.push([polyline[0], polyline[0]]);
	for (let i = 1; i < polyline.length; i++) legs.push([polyline[i - 1], polyline[i]]);
	const cellLat = Math.max(reachM, 1) / METRES_PER_DEGREE;
	const reference = polyline.length ? Math.cos(polyline[0].lat * RADIANS) : 1;
	const cellLng = cellLat / Math.max(reference, 0.01);
	const cells = new Map<number, number[]>();
	/** Legs near a pole or spanning a huge area: checked against every point. */
	const everywhere: number[] = [];
	const key = (x: number, y: number) => x * 4_194_304 + y;
	legs.forEach(([a, b], index) => {
		// `pointToSegmentMetres` scales only longitude by the cosine of the leg start's
		// latitude, so a point within reach is at most reach / METRES_PER_DEGREE degrees of
		// latitude away and reach / cos times that in longitude.
		const cos = Math.cos(a.lat * RADIANS);
		if (cos < 1e-3) {
			everywhere.push(index);
			return;
		}
		const dLat = (reachM * INDEX_SAFETY) / METRES_PER_DEGREE;
		const dLng = dLat / cos;
		const x0 = Math.floor((Math.min(a.lng, b.lng) - dLng) / cellLng);
		const x1 = Math.floor((Math.max(a.lng, b.lng) + dLng) / cellLng);
		const y0 = Math.floor((Math.min(a.lat, b.lat) - dLat) / cellLat);
		const y1 = Math.floor((Math.max(a.lat, b.lat) + dLat) / cellLat);
		if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_LEG_CELLS) {
			everywhere.push(index);
			return;
		}
		for (let x = x0; x <= x1; x++)
			for (let y = y0; y <= y1; y++) {
				const cell = cells.get(key(x, y));
				if (cell) cell.push(index);
				else cells.set(key(x, y), [index]);
			}
	});
	return {
		distanceWithin(point) {
			let best = Infinity;
			const near = cells.get(key(Math.floor(point.lng / cellLng), Math.floor(point.lat / cellLat)));
			for (const list of [near ?? [], everywhere])
				for (const index of list) {
					const [a, b] = legs[index];
					best = Math.min(best, pointToSegmentMetres(point, a, b));
				}
			return best;
		}
	};
}
