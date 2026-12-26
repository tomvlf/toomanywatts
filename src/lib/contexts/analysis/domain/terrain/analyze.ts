// SPDX-License-Identifier: Apache-2.0
/**
 * @file Searches one GPS track for climbs.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { detectClimbs, type Climb, type TerrainPoint } from './climbs';
import type { ClimbGroupMerge, ClimbGroupRef, ClimbIndex } from './climbGroups';

/** One terrain analysis request to the worker: the points of one track. */
export type AnalyzeRequest = Readonly<{
	/** What is asked. */
	kind: 'analyze';
	/** The points of the track; null marks a gap. */
	points: readonly (TerrainPoint | null)[];
	/** The analyzed track, so its own previously stored climbs never match it again. */
	trackId?: ID;
}>;

/** Everything one track's terrain analysis produces, before it is stored. */
export type TrackAnalysis = Readonly<{
	/** The climbs that were found. */
	climbs: readonly Climb[];
	/** Group of each climb, in climb order; empty when no climb index was offered. */
	climbGroups: readonly ClimbGroupRef[];
	/** Existing groups joined by a climb that matched more than one historical group. */
	climbGroupMerges: readonly ClimbGroupMerge[];
}>;

/** Mirrors the format parsers' point ceiling: a longer stream is refused, not truncated. */
export const MAX_TRACK_POINTS = 5_000_000;

/**
 * Detect the climbs of one point stream and recognize which earlier climbs they repeat.
 * Matching is geometric only: elapsed times stay with the caller's own clock.
 */
export function analyzeTrackTerrain(
	points: readonly (TerrainPoint | null)[],
	climbIndex?: ClimbIndex,
	trackId?: ID
): Result<TrackAnalysis> {
	if (points.length > MAX_TRACK_POINTS) return err('This track is too long to analyze.');
	const climbs = detectClimbs(points);
	if (!climbs.ok) return climbs;
	const grouping = climbIndex
		? climbIndex.group(
				climbs.value.map((climb) => {
					const path: LatLng[] = [];
					for (let i = climb.start; i <= climb.end; i++) {
						const point = points[i];
						if (point) path.push({ lat: point.lat, lng: point.lng });
					}
					return { polyline: path, gain: climb.gain, faint: climb.faint };
				}),
				trackId
			)
		: { groups: [], merges: [] };
	return ok({
		climbs: climbs.value,
		climbGroups: grouping.groups,
		climbGroupMerges: grouping.merges
	});
}
