// SPDX-License-Identifier: Apache-2.0
import { tracker, type TrackRequest } from '../../domain/tracking';
import { haversineMetres } from '../../domain/services/distance';
import type { SegmentRollup } from '../../domain/services/rollup';
import type { GeoFix, TrackPoint } from '../../domain/model';

// Retain state across messages, not across sessions: the cockpit terminates this worker on stop.
const processBatch = tracker();
/** Downsample to at most one fix per 900 ms; the browser watch is already near 1 Hz. */
const MIN_FIX_SPACING_MS = 900;

let lastKept: GeoFix | undefined;
let lastPoint: TrackPoint | undefined;
let segment: SegmentRollup = { distance: 0, elevationGain: 0, movingTime: 0 };

/** Accumulate the current segment's measured totals; a split restarts the segment. */
function accumulate(points: readonly TrackPoint[]): SegmentRollup {
	for (const point of points) {
		if (point.split || !lastPoint) {
			segment = { distance: 0, elevationGain: 0, movingTime: 0 };
		} else if (!point.paused) {
			// Paused fixes contribute nothing: standing still must not add jitter distance or gain.
			segment = {
				distance: segment.distance + haversineMetres(lastPoint, point),
				elevationGain:
					segment.elevationGain +
					(lastPoint.elevation !== null && point.elevation !== null
						? Math.max(0, point.elevation - lastPoint.elevation)
						: 0),
				movingTime: segment.movingTime + (point.at <= lastPoint.at ? 0 : point.at - lastPoint.at)
			};
		}
		lastPoint = point;
	}
	return segment;
}

/** Request envelope from the track-processor gateway: one reply per posted id. */
type Envelope = { id: number; payload: TrackRequest };

/** Reply with the enriched batch and the live segment rollup, never the full growing track. */
self.onmessage = ({ data }: MessageEvent<Envelope>) => {
	// Admit the first fix of every ~1 Hz slice and drop the burst in between.
	const fixes: GeoFix[] = [];
	for (const fix of data.payload.fixes) {
		if (lastKept && fix.at - lastKept.at < MIN_FIX_SPACING_MS) continue;
		lastKept = fix;
		fixes.push(fix);
	}
	const result = processBatch({ ...data.payload, fixes });
	self.postMessage({
		id: data.id,
		result: result.ok
			? { ok: true as const, value: { points: result.value, rollup: accumulate(result.value) } }
			: result
	});
};
