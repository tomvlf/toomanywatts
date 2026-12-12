// SPDX-License-Identifier: Apache-2.0
import type { Track } from '../../domain/model';
import { rollup, type SegmentRollup } from '../../domain/services/rollup';

/** Measured totals for one stored track, summed over its segments without bridging gaps. */
export type TrackTotals = Readonly<{
	/** One rollup per stored segment, in order. */
	segments: readonly SegmentRollup[];
	distance: number;
	elevationGain: number;
	movingTime: number;
}>;

/** Sum the measured distance, gain and moving time of a saved track's segments. */
export function readTrackTotals(track: Track): TrackTotals {
	const segments = track.segments.map((segment) => rollup(segment.points));
	return {
		segments,
		distance: segments.reduce((sum, rollup) => sum + rollup.distance, 0),
		elevationGain: segments.reduce((sum, rollup) => sum + rollup.elevationGain, 0),
		movingTime: segments.reduce((sum, rollup) => sum + rollup.movingTime, 0)
	};
}
