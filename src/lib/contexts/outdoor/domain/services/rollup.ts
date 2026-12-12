// SPDX-License-Identifier: Apache-2.0
import type { TrackPoint } from '../model';
import { haversineMetres } from './distance';

/** Aggregates for one segment; every value is measured, never extrapolated across a gap. */
export type SegmentRollup = Readonly<{
	/** Metres travelled inside the segment. */
	distance: number;
	/** Metres climbed between consecutive smoothed altitudes; descents add nothing. */
	elevationGain: number;
	/** Milliseconds the athlete was moving; paused fixes contribute no time. */
	movingTime: number;
}>;

/** Sum measured distance, gain and moving time over one segment's points. */
export function rollup(points: readonly TrackPoint[]): SegmentRollup {
	let distance = 0;
	let elevationGain = 0;
	let movingTime = 0;
	let previous: TrackPoint | undefined;
	for (const point of points) {
		if (previous) {
			// Paused fixes contribute nothing: standing still must not add jitter distance or gain.
			if (!point.paused) {
				distance += haversineMetres(previous, point);
				if (previous.elevation !== null && point.elevation !== null)
					elevationGain += Math.max(0, point.elevation - previous.elevation);
				if (point.at > previous.at) movingTime += point.at - previous.at;
			}
		}
		previous = point;
	}
	return { distance, elevationGain, movingTime };
}
