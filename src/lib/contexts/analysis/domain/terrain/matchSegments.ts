// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks whether a ride went over a known piece of road.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { indexPath } from './geo';

/** A previously seen segment offered for matching. */
export type KnownSegment = Readonly<{ id: ID; points: readonly LatLng[] }>;

/** A candidate that covered a known segment, with the evidence for the match. */
export type SegmentMatch = Readonly<{
	/** The unique name of the piece of road. */
	id: ID;
	/** Share of the segment's points the candidate came within `thresholdM` of. */
	coverage: number;
	/** Largest of those point-to-path distances, the covered Hausdorff distance in metres. */
	hausdorffM: number;
}>;

/** How closely a ride must follow a stored segment to count as riding it. */
export type MatchThresholds = Readonly<{
	/** Maximum point-to-path distance in metres for a point to count as covered. */
	thresholdM: number;
	/** Minimum covered share of the segment; partial overlaps never match. */
	minOverlap: number;
}>;

/** Within 30 m for 90% of the segment: tight enough to keep parallel roads apart. */
export const MATCH_DEFAULTS: Readonly<Required<MatchThresholds>> = Object.freeze({
	thresholdM: 30,
	minOverlap: 0.9
});

/** The fewest covered points out of `count` that reach `share`, or Infinity if none do. */
function fewestCovered(count: number, share: number): number {
	let fewest = Math.max(0, Math.ceil(share * count));
	// Exact share arithmetic: correct the rounding of share * count in both directions.
	while (fewest > 0 && (fewest - 1) / count >= share) fewest--;
	while (fewest <= count && fewest / count < share) fewest++;
	return fewest > count ? Infinity : fewest;
}

/**
 * Find the known segments a candidate path covered. Geometric matching is direction-free:
 * a ride counts whether it was done forwards or backwards. The candidate may be longer
 * than the segment, but at least `minOverlap` of the segment's points must lie within
 * `thresholdM` of the candidate's path, so a crossing street or a half-ride never matches.
 *
 * The candidate's path is indexed once, so each point checks only nearby legs, and a
 * segment is dropped as soon as too many of its points were missed to still match.
 * Neither shortcut changes a match, its coverage or its distance.
 */
export function matchSegments(
	candidate: readonly LatLng[],
	known: readonly KnownSegment[],
	overrides: Partial<MatchThresholds> = {}
): SegmentMatch[] {
	const options: Required<MatchThresholds> = { ...MATCH_DEFAULTS, ...overrides };
	const path = indexPath(candidate, options.thresholdM);
	const matches: SegmentMatch[] = [];
	for (const segment of known) {
		const count = segment.points.length;
		if (count < 2) continue;
		const allowedMisses = count - fewestCovered(count, options.minOverlap);
		let covered = 0;
		let missed = 0;
		let worst = 0;
		for (const point of segment.points) {
			const distance = path.distanceWithin(point);
			if (distance <= options.thresholdM) {
				covered++;
				worst = Math.max(worst, distance);
			} else if (++missed > allowedMisses) break;
		}
		if (missed > allowedMisses) continue;
		const coverage = covered / count;
		if (coverage >= options.minOverlap)
			matches.push({ id: segment.id, coverage, hausdorffM: worst });
	}
	return matches;
}
