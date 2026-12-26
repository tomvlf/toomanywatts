// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adds up distance, climbed metres and moving time.
 */

import type { TrackPoint } from '../model';
import { haversineMetres } from '$lib/shared-kernel/distance';

/** Aggregates for one segment; every value is measured, never extrapolated across a gap. */
export type SegmentRollup = Readonly<{
	/** Metres travelled inside the segment. */
	distance: number;
	/** Metres climbed, counting only rises of at least `climbStep`. */
	elevationGain: number;
	/** Milliseconds the athlete was moving; pauses and standing still contribute no time. */
	movingTime: number;
}>;

/** Below this speed (m/s, 1.8 km/h) the athlete stands still, as in the activity summary. */
export const MOVING_SPEED_MPS = 0.5;
/** A fix's own speed describes at most this long before it; over a longer gap distance decides. */
const SPEED_COVERS_MS = 10_000;
/** A rise smaller than this is altitude noise: the step Strava uses for barometric altitude. */
export const CLIMB_THRESHOLD_M = 2;
/** The step Strava uses without a barometer. */
export const GPS_CLIMB_THRESHOLD_M = 10;
/**
 * The smallest rise that counts at a point. Only the phone's own GPS reports an accuracy, and
 * its altitude wanders by metres; imported files carry none, and most come from a barometer.
 */
const climbStep = ({ accuracy }: TrackPoint) =>
	accuracy === null ? CLIMB_THRESHOLD_M : GPS_CLIMB_THRESHOLD_M;

/**
 * Add up one segment's points as they arrive, for a stored track and a live one alike.
 * Imported files mark no pauses, so a step slower than `MOVING_SPEED_MPS` counts as a stop.
 */
export function segmentRollup() {
	let distance = 0;
	let elevationGain = 0;
	let movingTime = 0;
	let previous: TrackPoint | undefined;
	/** The lowest altitude since the last counted rise or, while rising, the last counted one. */
	let base: number | null = null;
	let rising = false;

	/** Counts climbed metres; a rise counts only once it is larger than `step`. */
	function climb(from: number | null, to: number | null, moving: boolean, step: number) {
		if (from === null || to === null) {
			// Never count a rise across missing altitude.
			base = to;
			rising = false;
			return;
		}
		base ??= from;
		// An altimeter drifts at a stop: move the reference along instead of counting a climb.
		if (!moving) base += to - from;
		else if (to - base >= (rising ? 0 : step)) {
			elevationGain += to - base;
			base = to;
			rising = true;
		} else if (!rising || base - to >= step) {
			base = Math.min(base, to);
			rising = false;
		}
	}

	return {
		/** Adds one point to the totals. */
		add(point: TrackPoint) {
			if (previous) {
				const elapsed = Math.max(0, point.at - previous.at);
				let moving = false;
				// Paused fixes contribute nothing: standing still must not add jitter distance or gain.
				if (!point.paused) {
					const metres = haversineMetres(previous, point);
					distance += metres;
					const speed =
						point.speedMps !== null && elapsed <= SPEED_COVERS_MS
							? point.speedMps
							: metres / (elapsed / 1000);
					moving = elapsed > 0 && speed >= MOVING_SPEED_MPS;
					if (moving) movingTime += elapsed;
				}
				climb(previous.elevation, point.elevation, moving, climbStep(point));
			}
			previous = point;
		},
		value: (): SegmentRollup => ({ distance, elevationGain, movingTime })
	};
}

/** Sum measured distance, gain and moving time over one segment's points. */
export function rollup(points: readonly TrackPoint[]): SegmentRollup {
	const segment = segmentRollup();
	for (const point of points) segment.add(point);
	return segment.value();
}
