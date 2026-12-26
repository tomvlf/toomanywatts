// SPDX-License-Identifier: Apache-2.0
/**
 * @file Thins out a path before it is drawn. Thousands of points would make a phone slow, and nobody can
 * see the difference.
 */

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

/** New points appended to the last downsampled path before it is downsampled again. */
export const LIVE_PATH_REFRESH = 60;

/**
 * A downsampled path for a track that grows while it is drawn. The full pass reads every
 * point, so it runs again only after `refresh` new points (about a minute at 1 Hz); between
 * passes the new points are appended to the last result. Each call is then small, however
 * long the ride, and the line stays within budget plus refresh points. A shorter input than
 * last time (a new ride) starts over.
 */
export function liveDisplayPath(
	budget: number = DISPLAY_POINT_BUDGET,
	refresh: number = LIVE_PATH_REFRESH
): (points: readonly LatLng[]) => LatLng[] {
	let base: LatLng[] = [];
	let covered = 0;
	/** Only the place of a point, without its other data. */
	const position = ({ lat, lng }: LatLng): LatLng => ({ lat, lng });
	return (points) => {
		if (points.length < covered || points.length - covered >= refresh || points.length <= budget) {
			base = displayPath(points, budget).map(position);
			covered = points.length;
			return base;
		}
		const path = base.slice();
		for (let index = covered; index < points.length; index++) path.push(position(points[index]));
		return path;
	};
}
