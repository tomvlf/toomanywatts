// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts a GPS track beside the other measurements, so a moment in the chart has a place on the map.
 */

import { PROFILE_STEP_M, resampleProfile } from '$lib/shared-kernel/elevation-profile';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { segmentRollup, type Track } from '$lib/contexts/outdoor/domain/ports';
import type { Timeline } from '../../domain/activity-streams/timeline';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';

/**
 * The distance and climb the GPS measured so far, fix by fix, on the session clock. The three
 * arrays share indexes and are ordered by time. A paused fix, a stop or a GPS gap adds nothing.
 */
export type RouteProgress = Readonly<{
	/** Seconds since the activity's first sample. */
	seconds: Float64Array;
	/** Metres travelled. */
	metres: Float64Array;
	/** Metres climbed; only meaningful when `measuredClimb` is true. */
	climbed: Float64Array;
	/** Whether the track has usable heights. */
	measuredClimb: boolean;
}>;

/** The GPS track on the activity's timeline: what the chart and the map need per bucket. */
export type TrackOnTimeline = Readonly<{
	/** Null where no fix lies close enough to the bucket: the map shows no dot then. */
	positions: readonly (LatLng | null)[];
	/** Height above sea level, in metres; null when unknown. */
	elevation: readonly (number | null)[];
	/** Percent, from the smoothed profile over the bucket; null without a measured altitude. */
	grade: readonly (number | null)[];
	/** km/h covered in the bucket; null where the GPS has no fix. */
	speed: readonly (number | null)[];
	/** The distance and climb so far. */
	progress: RouteProgress;
}>;

/** A fix further than this from a bucket's middle (ms) is not shown for it. */
const MIN_TOLERANCE_MS = 5_000;

/** Index of the last value at or below `wanted`; 0 when all are above. Values never fall. */
function lastAtOrBelow(values: Float64Array, wanted: number): number {
	let low = 0;
	let high = values.length - 1;
	while (low < high) {
		const middle = (low + high + 1) >> 1;
		if (values[middle] <= wanted) low = middle;
		else high = middle - 1;
	}
	return low;
}

/** Read `values` at a moment, in a straight line between the fixes on either side. */
function readAt(progress: RouteProgress, values: Float64Array, second: number): number {
	const { seconds } = progress;
	if (!seconds.length) return 0;
	const i = lastAtOrBelow(seconds, second);
	if (second <= seconds[i] || i + 1 >= seconds.length) return values[i];
	const share = (second - seconds[i]) / (seconds[i + 1] - seconds[i]);
	return values[i] + (values[i + 1] - values[i]) * share;
}

/** Metres travelled by a moment of the session clock. */
export const metresAt = (progress: RouteProgress, second: number) =>
	readAt(progress, progress.metres, second);

/** Metres climbed between two moments; null when the track measured no altitude. */
export const climbedBetween = (progress: RouteProgress, from: number, to: number) =>
	progress.measuredClimb
		? readAt(progress, progress.climbed, to) - readAt(progress, progress.climbed, from)
		: null;

/** The moment the route first reached a distance, in seconds of the session clock. */
export function secondAtMetres(progress: RouteProgress, metres: number): number {
	const { seconds, metres: travelled } = progress;
	if (!seconds.length) return 0;
	let low = 0;
	let high = travelled.length - 1;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (travelled[middle] < metres) low = middle + 1;
		else high = middle;
	}
	if (low === 0 || travelled[low] <= metres) return seconds[low];
	const share = (metres - travelled[low - 1]) / (travelled[low] - travelled[low - 1]);
	return seconds[low - 1] + (seconds[low] - seconds[low - 1]) * share;
}

/** Add up distance and climb with the rule of the activity's own totals, so parts add up to it. */
function measureProgress(track: Track, startAt: number): RouteProgress {
	const count = track.segments.reduce((sum, segment) => sum + segment.points.length, 0);
	const seconds = new Float64Array(count);
	const metres = new Float64Array(count);
	const climbed = new Float64Array(count);
	let measuredClimb = false;
	let i = 0;
	let far = 0;
	let up = 0;
	for (const { points } of track.segments) {
		const segment = segmentRollup();
		for (const point of points) {
			segment.add(point);
			const { distance, elevationGain } = segment.value();
			if (point.elevation !== null) measuredClimb = true;
			// A clock that steps back cannot be searched: hold the last moment instead.
			const second = (point.at - startAt) / 1000;
			seconds[i] = i ? Math.max(seconds[i - 1], second) : second;
			metres[i] = far + distance;
			climbed[i] = up + elevationGain;
			i++;
		}
		const { distance, elevationGain } = segment.value();
		far += distance;
		up += elevationGain;
	}
	return { seconds, metres, climbed, measuredClimb };
}

/** Grade per bucket: the mean slope of the smoothed 10 m profile over the metres it covered. */
function grades(
	track: Track,
	line: Timeline,
	progress: RouteProgress,
	elevation: readonly (number | null)[]
): (number | null)[] {
	const none = elevation.map(() => null);
	const total = progress.metres[progress.metres.length - 1] ?? 0;
	const measured = track.segments
		.flatMap(({ points }) => points)
		.flatMap((point, i) =>
			point.elevation === null ? [] : [{ d: progress.metres[i], alt: point.elevation }]
		);
	const profile = resampleProfile(measured, total);
	if (!profile.ok) return none;
	const grid = profile.value;
	/** The step of the height profile nearest to a distance in metres. */
	const index = (metres: number) =>
		Math.min(grid.length - 1, Math.max(0, Math.round(metres / PROFILE_STEP_M)));
	return line.x.map((start, bucket) => {
		if (elevation[bucket] === null) return null;
		const from = index(metresAt(progress, start));
		const to = index(metresAt(progress, start + line.bucketSeconds));
		let sum = 0;
		for (let i = from; i <= to; i++) sum += grid[i].grade;
		return sum / (to - from + 1);
	});
}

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
	const progress = measureProgress(track, line.startAt);
	const positions: (LatLng | null)[] = [];
	const elevation: (number | null)[] = [];
	const speed: (number | null)[] = [];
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
		const covered = metresAt(progress, start + line.bucketSeconds) - metresAt(progress, start);
		speed.push(nearest ? (covered / line.bucketSeconds) * 3.6 : null);
	}
	return { positions, elevation, grade: grades(track, line, progress, elevation), speed, progress };
}
