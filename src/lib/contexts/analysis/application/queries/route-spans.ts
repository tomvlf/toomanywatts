// SPDX-License-Identifier: Apache-2.0
import { LAND_POINTS, LAND_SPAN, type LandPoint } from '../../domain/activity-streams/land';
import type { Timeline } from '../../domain/activity-streams/timeline';
import type { TimeSpan } from '../../domain/ports';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import type { RideClimbDto } from './climbs';
import {
	metresAt,
	secondAtMetres,
	type RouteProgress,
	type TrackOnTimeline
} from './track-timeline';

/** One stretch of the route by distance, with the time it took place. */
export type DistanceSpan = TimeSpan & Readonly<{ fromKm: number; toKm: number }>;

/** Candidate split lengths in km; the shortest giving at most the wanted rows is used. */
const LENGTHS = [1, 2, 5, 10, 20, 50, 100];
/** A last stretch shorter than this (km) is GPS drift, not a split. */
const MIN_REST_KM = 0.05;

/**
 * Cut the route into equal distances. Runners read every kilometre, so `every` can fix the
 * length; otherwise the shortest length that stays within `rows` is used. The last stretch is
 * whatever is left and carries its own real length.
 */
export function distanceSpans(
	progress: RouteProgress,
	options: Readonly<{ rows: number; every?: number }>
): DistanceSpan[] {
	const last = progress.metres.length - 1;
	const totalKm = last < 0 ? 0 : progress.metres[last] / 1000;
	if (totalKm < MIN_REST_KM) return [];
	const length =
		options.every ??
		LENGTHS.find((km) => Math.ceil(totalKm / km) <= options.rows) ??
		LENGTHS[LENGTHS.length - 1];
	const spans: DistanceSpan[] = [];
	for (let fromKm = 0; totalKm - fromKm >= MIN_REST_KM; fromKm += length) {
		const toKm = Math.min(totalKm, fromKm + length);
		const rest = totalKm - toKm < MIN_REST_KM;
		spans.push({
			fromKm,
			toKm: rest ? totalKm : toKm,
			from: secondAtMetres(progress, fromKm * 1000),
			to: rest ? progress.seconds[last] + 1 : secondAtMetres(progress, toKm * 1000)
		});
		if (rest) break;
	}
	return spans;
}

/** A climb of the ride with its place on the session clock. */
export type PlacedClimb = RideClimbDto & Readonly<{ span: TimeSpan }>;

/**
 * Put the ride's climbs on the session clock by the times of their first and last fix. A climb
 * whose fixes are gone, or lie outside the activity, has no place on it and is left out.
 */
export function placeClimbs(
	track: Track,
	line: Pick<Timeline, 'startAt' | 'duration'>,
	climbs: readonly RideClimbDto[]
): PlacedClimb[] {
	const fixes = flattenTrack(track);
	const second = (index: number) => {
		const fix = fixes[index];
		return fix ? (fix.at - line.startAt) / 1000 : null;
	};
	return climbs.flatMap((climb) => {
		const from = second(climb.startIdx);
		const to = second(climb.endIdx);
		if (from === null || to === null || to <= from || from < 0 || from >= line.duration) return [];
		return [{ ...climb, span: { from, to: Math.min(line.duration, to) } }];
	});
}

/** One bucket of the route on the drawing plane; null where the GPS has no fix. */
export type RoutePlane = readonly (readonly [number, number] | null)[];

/**
 * Lay the route on a flat plane centred on 0,0, north up, with its longer side `LAND_SPAN`
 * long. A degree of longitude is narrower away from the equator, so shapes keep their form.
 * Null without at least two different positions: there is no route to draw.
 */
export function routePlane(positions: TrackOnTimeline['positions']): RoutePlane | null {
	const known = positions.filter((position) => position !== null);
	if (known.length < 2) return null;
	const middle = known.reduce((sum, { lat }) => sum + lat, 0) / known.length;
	const shrink = Math.cos((middle * Math.PI) / 180);
	let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
	for (const { lat, lng } of known) {
		left = Math.min(left, lng * shrink);
		right = Math.max(right, lng * shrink);
		top = Math.min(top, -lat);
		bottom = Math.max(bottom, -lat);
	}
	const longer = Math.max(right - left, bottom - top);
	if (!(longer > 0)) return null;
	const scale = LAND_SPAN / longer;
	return positions.map(
		(position) =>
			position && [
				(position.lng * shrink - (left + right) / 2) * scale,
				(-position.lat - (top + bottom) / 2) * scale
			]
	);
}

/** Route points with their altitude for the contour land, evenly picked and capped. */
export function landPoints(
	plane: RoutePlane,
	elevation: TrackOnTimeline['elevation']
): LandPoint[] {
	const known = plane.flatMap((point, i) => {
		const alt = elevation[i];
		return point && alt !== null && alt !== undefined ? [{ x: point[0], y: point[1], alt }] : [];
	});
	if (known.length <= LAND_POINTS) return known;
	return Array.from(
		{ length: LAND_POINTS },
		(_, i) => known[Math.round((i * (known.length - 1)) / (LAND_POINTS - 1))]
	);
}

/** Kilometres travelled by the start of each timeline bucket, for a chart ruled by distance. */
export const bucketKilometres = (progress: RouteProgress, starts: readonly number[]) =>
	starts.map((start) => metresAt(progress, start) / 1000);
