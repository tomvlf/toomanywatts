// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { detectClimbs, type Climb, type TerrainPoint } from './climbs';
import { matchSegments, type KnownSegment, type SegmentMatch } from './matchSegments';
import { segmentSpans, type SegmentSpan } from './segments';
import type { ClimbGroupMerge, ClimbGroupRef, ClimbIndex } from './climbGroups';

/** One terrain analysis request to the worker: the track points and the segments to match. */
export type AnalyzeRequest = Readonly<{
	kind: 'analyze';
	points: readonly (TerrainPoint | null)[];
	/**
	 * Previously seen segments offered for matching, already downsampled. Absent: the
	 * segments a long-lived worker holds from earlier KnownSegmentSync messages.
	 */
	known?: readonly KnownSegment[];
	/** The analyzed track, so its own previously stored climbs never match it again. */
	trackId?: ID;
}>;

/**
 * Update the known segments a long-lived terrain worker holds between requests, so a
 * history of segments crosses to it once instead of with every track.
 */
export type KnownSegmentSync = Readonly<{
	kind: 'known-sync';
	add: readonly KnownSegment[];
	remove: readonly ID[];
}>;

/** Everything one track's terrain analysis produces, before it is stored. */
export type TrackAnalysis = Readonly<{
	climbs: readonly Climb[];
	spans: readonly SegmentSpan[];
	/** Matches carry the index of the span that covered the known segment. */
	matches: readonly (SegmentMatch & { span: number })[];
	/** Group of each climb, in climb order; empty when no climb index was offered. */
	climbGroups: readonly ClimbGroupRef[];
	/** Existing groups joined by a climb that matched more than one historical group. */
	climbGroupMerges: readonly ClimbGroupMerge[];
}>;

/** Mirrors the format parsers' point ceiling: a longer stream is refused, not truncated. */
export const MAX_TRACK_POINTS = 5_000_000;

/**
 * Detect the climbs and uninterrupted spans of one point stream, and recognize which
 * previously seen segments the stream's spans covered. Matching is geometric only:
 * elapsed times stay with the caller's own clock, not with this pure function.
 */
export function analyzeTrackTerrain(
	points: readonly (TerrainPoint | null)[],
	known: readonly KnownSegment[] = [],
	climbIndex?: ClimbIndex,
	trackId?: ID
): Result<TrackAnalysis> {
	if (points.length > MAX_TRACK_POINTS) return err('This track is too long to analyze.');
	const spans = segmentSpans(points);
	const climbs = detectClimbs(points);
	if (!climbs.ok) return climbs;
	const matches: (SegmentMatch & { span: number })[] = [];
	spans.forEach((span, index) => {
		const polyline: LatLng[] = [];
		for (let i = span.start; i <= span.end; i++) {
			const point = points[i];
			if (point) polyline.push({ lat: point.lat, lng: point.lng });
		}
		for (const match of matchSegments(polyline, known)) matches.push({ ...match, span: index });
	});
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
		spans,
		matches,
		climbGroups: grouping.groups,
		climbGroupMerges: grouping.merges
	});
}
