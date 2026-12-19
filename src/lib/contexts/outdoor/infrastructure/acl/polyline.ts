// SPDX-License-Identifier: Apache-2.0
import { decodePolyline, encodePolyline } from '$lib/formats/polyline';
import { ok, type Result } from '$lib/shared-kernel/types';
import type {
	EncodedRouteSegment,
	EncodedSegment,
	Route,
	RouteRow,
	StoredRoute,
	StoredTrack,
	Track,
	TrackRow,
	TrackPoint
} from '../../domain/model';
import type { TrackCensus, TrackLines } from '../../domain/ports';
import { normalizeRouteRow, normalizeTrackRow } from '../../domain/services/normalize';

/** A stored row is encoded when its segments carry polyline text instead of point objects. */
const isEncodedTrack = (row: StoredTrack): row is TrackRow =>
	'segments' in row && (row.segments.length === 0 || 'poly' in row.segments[0]);

const isEncodedRoute = (row: StoredRoute): row is RouteRow =>
	'segments' in row && (row.segments.length === 0 || 'poly' in row.segments[0]);

/** Encode one track segment, omitting sidecar arrays that hold no measurement at all. */
function encodeSegment(points: readonly TrackPoint[]): EncodedSegment {
	const elevation: (number | null)[] = [];
	const speed: (number | null)[] = [];
	const accuracy: (number | null)[] = [];
	const grade: (number | null)[] = [];
	const split: number[] = [];
	points.forEach((point, index) => {
		if (point.split) split.push(index);
		elevation.push(point.elevation);
		speed.push(point.speedMps);
		accuracy.push(point.accuracy);
		grade.push(point.grade);
	});
	return {
		poly: encodePolyline(points),
		at: points.map((point) => ('at' in point ? point.at : 0)),
		paused: points.map((point) => ('paused' in point && point.paused ? 1 : 0)),
		...(elevation.some((value) => value !== null) ? { elevation } : {}),
		...(speed.some((value) => value !== null) ? { speed } : {}),
		...(accuracy.some((value) => value !== null) ? { accuracy } : {}),
		...(grade.some((value) => value !== null) ? { grade } : {}),
		...(split.length ? { split } : {})
	};
}

/** Decode one stored segment, restoring null for every measurement it never carried. */
function decodeSegment(segment: EncodedSegment): Result<TrackPoint[]> {
	const coordinates = decodePolyline(segment.poly);
	if (!coordinates.ok) return coordinates;
	return ok(
		coordinates.value.map((point, index) => ({
			...point,
			at: segment.at[index] ?? 0,
			elevation: segment.elevation?.[index] ?? null,
			speedMps: segment.speed?.[index] ?? null,
			accuracy: segment.accuracy?.[index] ?? null,
			paused: segment.paused[index] === 1,
			grade: segment.grade?.[index] ?? null,
			...(segment.split?.includes(index) ? { split: true } : {})
		}))
	);
}

/** Encode a track for storage; the compact row is what the database keeps. */
export function encodeTrack(track: Track): TrackRow {
	return {
		id: track.id,
		sport: track.sport,
		startedAt: track.startedAt,
		status: track.status,
		segments: track.segments.map((segment) => encodeSegment(segment.points))
	};
}

/** Encode a route for storage, keeping every segment gap separate. */
export function encodeRoute(route: Route): RouteRow {
	return {
		id: route.id,
		name: route.name,
		sport: route.sport,
		segments: route.segments.map((segment) => {
			const alt: (number | null)[] = [];
			const time: (number | null)[] = [];
			for (const point of segment) {
				alt.push(point.alt);
				time.push(point.time);
			}
			return {
				poly: encodePolyline(segment),
				...(alt.some((value) => value !== null) ? { alt } : {}),
				...(time.some((value) => value !== null) ? { time } : {})
			} satisfies EncodedRouteSegment;
		})
	};
}

/** Upgrade any stored track row, from the current encoded format or any decoded generation. */
export function upgradeTrackRow(row: StoredTrack): Result<Track> {
	if (isEncodedTrack(row)) {
		const segments = [];
		for (const segment of row.segments) {
			const points = decodeSegment(segment);
			if (!points.ok) return points;
			segments.push({ points: points.value });
		}
		return ok({
			id: row.id,
			sport: row.sport,
			startedAt: row.startedAt,
			status: row.status,
			segments
		});
	}
	// Decoded rows, including legacy flat points, upgrade through the domain normalizer.
	return ok(normalizeTrackRow(row));
}

/**
 * A stored track row's lines without decoding it: an encoded row hands over its polylines
 * as stored, with the fix count from its timestamps. A decoded legacy row is encoded here,
 * at the polyline format's 1e-5° (about 1 m) precision.
 */
export function trackLinesOf(row: StoredTrack): TrackLines {
	if (isEncodedTrack(row)) {
		return {
			id: row.id,
			sport: row.sport,
			fixes: row.segments.reduce((sum, segment) => sum + segment.at.length, 0),
			segments: row.segments.map((segment) => segment.poly)
		};
	}
	const track = normalizeTrackRow(row);
	return {
		id: track.id,
		sport: track.sport,
		fixes: track.segments.reduce((sum, segment) => sum + segment.points.length, 0),
		segments: track.segments.map((segment) => encodePolyline(segment.points))
	};
}

/**
 * One stored track row's share of the census without decoding it: `none` when it is not
 * saved, else whether any point carries a measured altitude. An encoded row answers from
 * its elevation sidecar, which storage omits while it holds no reading.
 */
export function trackCensusOf(row: StoredTrack): TrackCensus {
	if (isEncodedTrack(row)) {
		if (row.status !== 'saved') return 'none';
		const measured = row.segments.some((segment) =>
			segment.elevation?.some((value) => value != null)
		);
		return measured ? 'measured' : 'unmeasured';
	}
	const track = normalizeTrackRow(row);
	if (track.status !== 'saved') return 'none';
	const measured = track.segments.some((segment) =>
		segment.points.some((point) => point.elevation != null)
	);
	return measured ? 'measured' : 'unmeasured';
}

/** Upgrade any stored route row, from the current encoded format or any decoded generation. */
export function upgradeRouteRow(row: StoredRoute): Result<Route> {
	if (isEncodedRoute(row)) {
		const segments = [];
		for (const segment of row.segments) {
			const coordinates = decodePolyline(segment.poly);
			if (!coordinates.ok) return coordinates;
			segments.push(
				coordinates.value.map((point, index) => ({
					...point,
					alt: segment.alt?.[index] ?? null,
					time: segment.time?.[index] ?? null
				}))
			);
		}
		return ok({ id: row.id, name: row.name, sport: row.sport, segments });
	}
	return ok(normalizeRouteRow(row));
}
