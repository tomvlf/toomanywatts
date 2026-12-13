// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { pointToPolylineMetres } from './geo';

/** A previously seen segment offered for matching. */
export type KnownSegment = Readonly<{ id: ID; points: readonly LatLng[] }>;

/** A candidate that covered a known segment, with the evidence for the match. */
export type SegmentMatch = Readonly<{
	id: ID;
	/** Share of the segment's points the candidate came within `thresholdM` of. */
	coverage: number;
	/** Largest of those point-to-path distances, the covered Hausdorff distance in metres. */
	hausdorffM: number;
}>;

export type MatchThresholds = Readonly<{
	/** Maximum point-to-path distance in metres for a point to count as covered. */
	thresholdM: number;
	/** Minimum covered share of the segment; partial overlaps never match. */
	minOverlap: number;
}>;

export const MATCH_DEFAULTS: Readonly<Required<MatchThresholds>> = Object.freeze({
	thresholdM: 30,
	minOverlap: 0.9
});

/**
 * Find the known segments a candidate path covered. Geometric matching is direction-free:
 * a ride counts whether it was done forwards or backwards. The candidate may be longer
 * than the segment, but at least `minOverlap` of the segment's points must lie within
 * `thresholdM` of the candidate's path, so a crossing street or a half-ride never matches.
 */
export function matchSegments(
	candidate: readonly LatLng[],
	known: readonly KnownSegment[],
	overrides: Partial<MatchThresholds> = {}
): SegmentMatch[] {
	const options: Required<MatchThresholds> = { ...MATCH_DEFAULTS, ...overrides };
	const matches: SegmentMatch[] = [];
	for (const segment of known) {
		if (segment.points.length < 2) continue;
		let covered = 0;
		let worst = 0;
		for (const point of segment.points) {
			const distance = pointToPolylineMetres(point, candidate);
			if (distance <= options.thresholdM) {
				covered++;
				worst = Math.max(worst, distance);
			}
		}
		const coverage = covered / segment.points.length;
		if (coverage >= options.minOverlap)
			matches.push({ id: segment.id, coverage, hausdorffM: worst });
	}
	return matches;
}
