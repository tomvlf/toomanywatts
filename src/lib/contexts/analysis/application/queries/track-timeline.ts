// SPDX-License-Identifier: Apache-2.0
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { Timeline } from '../../domain/activity-streams/timeline';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';

/** The GPS track on the activity's timeline: one position and elevation per chart bucket. */
export type TrackOnTimeline = Readonly<{
	/** Null where no fix lies close enough to the bucket: the map shows no dot then. */
	positions: readonly (LatLng | null)[];
	elevation: readonly (number | null)[];
}>;

/** A fix further than this from a bucket's middle (ms) is not shown for it. */
const MIN_TOLERANCE_MS = 5_000;

/**
 * Join a saved track to the timeline by time, so the chart's crosshair can place a dot on
 * the map and the profile can share the chart's axis. Each bucket takes the fix nearest its
 * middle within the tolerance; a gap in the GPS stays a gap, never an interpolated point.
 * One pass over both, ordered by time: linear in the track's length.
 */
export function trackOnTimeline(track: Track, line: Timeline): TrackOnTimeline {
	const fixes = flattenTrack(track)
		.filter((point) => point !== null)
		.sort((a, b) => a.at - b.at);
	const tolerance = Math.max(MIN_TOLERANCE_MS, (line.bucketSeconds * 1000) / 2);
	const positions: (LatLng | null)[] = [];
	const elevation: (number | null)[] = [];
	let next = 0;
	for (const start of line.x) {
		const middle = line.startAt + (start + line.bucketSeconds / 2) * 1000;
		while (next + 1 < fixes.length && fixes[next + 1].at <= middle) next++;
		const candidates = [fixes[next], fixes[next + 1]].filter((fix) => fix !== undefined);
		const nearest = candidates.reduce<(typeof fixes)[number] | null>(
			(best, fix) =>
				Math.abs(fix.at - middle) <= tolerance &&
				(!best || Math.abs(fix.at - middle) < Math.abs(best.at - middle))
					? fix
					: best,
			null
		);
		positions.push(nearest && { lat: nearest.lat, lng: nearest.lng });
		elevation.push(nearest?.elevation ?? null);
	}
	return { positions, elevation };
}
