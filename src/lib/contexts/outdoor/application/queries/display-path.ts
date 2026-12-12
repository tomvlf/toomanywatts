// SPDX-License-Identifier: Apache-2.0
import { processData as downsample } from 'downsample-lttb';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** Cap for rendered paths: enough for a recognizable line, bounded for low-power canvas. */
export const DISPLAY_POINT_BUDGET = 600;

/**
 * Downsample a rendered path with Largest-Triangle-Three-Buckets for display only: the
 * stored track keeps every measured point, and short paths render unchanged. LTTB picks
 * the points that preserve the line's shape; the finish is always kept.
 */
export function displayPath(
	points: readonly LatLng[],
	budget: number = DISPLAY_POINT_BUDGET
): LatLng[] {
	if (budget < 3 || points.length <= budget) return [...points];
	// The algorithm works on [x, y] pairs; latitude carries the visual shape, the original
	// index maps each pick back to its full coordinate.
	const picked = downsample(
		points.map((point, index) => [index, point.lat]),
		budget
	);
	const keep = new Set(picked.map(([index]) => index));
	// The last point is not guaranteed by the algorithm; the line must end at the finish.
	keep.add(points.length - 1);
	return [...keep].sort((a, b) => a - b).map((index) => points[index]);
}
