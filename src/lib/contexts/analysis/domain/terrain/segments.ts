// SPDX-License-Identifier: Apache-2.0
import { haversineMetres } from '$lib/shared-kernel/distance';
import type { TerrainPoint } from './climbs';

/** An uninterrupted GPS span: a gap, pause or teleport starts a new one. */
export type SegmentSpan = Readonly<{
	/** Inclusive start and end indexes in the point stream the spans were derived from. */
	start: number;
	end: number;
}>;

/**
 * Split a point stream into its uninterrupted spans. A span needs at least two fixes;
 * altitude is irrelevant because a span records where the athlete went, not the terrain.
 */
export function segmentSpans(points: readonly (TerrainPoint | null)[]): SegmentSpan[] {
	const spans: SegmentSpan[] = [];
	let start = 0;
	let length = 0;
	points.forEach((point, i) => {
		if (point) {
			if (length === 0) start = i;
			length++;
		} else if (length > 1) {
			spans.push({ start, end: i - 1 });
			length = 0;
		} else if (length === 1) {
			length = 0;
		}
	});
	if (length > 1) spans.push({ start, end: points.length - 1 });
	return spans;
}

/** Surface length of one span in metres, without bridging what it does not contain. */
export function spanLengthM(points: readonly (TerrainPoint | null)[], span: SegmentSpan): number {
	let total = 0;
	let last: TerrainPoint | undefined;
	for (let i = span.start; i <= span.end; i++) {
		const point = points[i];
		if (!point) continue;
		if (last) total += haversineMetres(last, point);
		last = point;
	}
	return total;
}
