// SPDX-License-Identifier: Apache-2.0
import { application, outdoor } from '$lib/composition';
import type {
	ActivityStreams,
	Land,
	Timeline
} from '$lib/contexts/analysis/application/queries/activity-streams';
import {
	landPoints,
	planeFrame,
	routePlane,
	type PlaneFrame,
	type RoutePlane
} from '$lib/contexts/analysis/application/queries/route-spans';
import {
	trackOnTimeline,
	type TrackOnTimeline
} from '$lib/contexts/analysis/application/queries/track-timeline';
import { sheetSeries, type SheetSeries } from '$lib/contexts/analysis/ui/activity/sheet-series';
import type { Track } from '$lib/contexts/outdoor/application/dto';
import { messages } from '$lib/contexts/analysis/ui/messages';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/**
 * One activity's route as the activity page and the home page both draw it: the GPS track laid on
 * the samples' own timeline, and the contour land made from its altitudes.
 */

/** The saved GPS track, or why it cannot be shown. */
export async function readTrack(trackId: string | undefined): Promise<Result<Track | null>> {
	if (!trackId) return ok(null);
	try {
		const track = await (await outdoor()).getTrack(trackId);
		return track ? ok(track) : err(messages().track_gone);
	} catch (error) {
		return err(String(error));
	}
}

/** The readings and the route on one timeline; plane and frame are null without a route. */
export function routeOf(
	timeline: Timeline,
	track: Track | null
): Readonly<{
	/** The route on the moments of the samples. */
	joined: TrackOnTimeline | null;
	/** The measurements, ready to draw. */
	series: SheetSeries;
	/** Where the drawing lies in the world. */
	frame: PlaneFrame | null;
	/** The route as a flat drawing. */
	plane: RoutePlane | null;
}> {
	const joined = track && trackOnTimeline(track, timeline);
	const series = sheetSeries(timeline, joined);
	const frame = series.route ? planeFrame(series.route.positions) : null;
	const plane = series.route && frame ? routePlane(series.route.positions, frame) : null;
	return { joined, series, frame, plane };
}

/** The contour land around the route: decoration, so it comes after everything that is read. */
export async function loadLand({
	streams,
	plane,
	series
}: Readonly<{
	/** Asks the background worker to make the land. */
	streams: ActivityStreams | null;
	/** The route as a flat drawing. */
	plane: RoutePlane | null;
	/** The measurements with the heights. */
	series: SheetSeries | null;
}>): Promise<Land | null> {
	if (!streams || !plane || !series) return null;
	const points = landPoints(plane, series.elevation);
	if (points.length < 2) return null;
	const made = await streams.land(points);
	return made.ok ? made.value : null;
}

/** A route ready to draw, with the streams its land is still to come from. */
export type RidePicture = Readonly<{
	/** Asks the background worker for more. */
	streams: ActivityStreams;
	/** The measurements, ready to draw. */
	series: SheetSeries;
	/** The route as a flat drawing. */
	plane: RoutePlane;
}>;

/** One activity's route alone, by ID; null when it has none. */
export async function loadRoute(activityId: string): Promise<Result<RidePicture | null>> {
	const app = await application();
	const record = await app.activity(activityId);
	if (!record.ok) return record;
	const track = await readTrack(record.value.trackId);
	if (!track.ok) return track;
	if (!track.value) return ok(null);
	const streams = await app.openActivityStreams(activityId);
	if (!streams.ok) return streams;
	if (!streams.value) return ok(null);
	const timeline = await streams.value.timeline();
	if (!timeline.ok) return timeline;
	if (!timeline.value.x.length) return ok(null);
	const { series, plane } = routeOf(timeline.value, track.value);
	return ok(plane && { streams: streams.value, series, plane });
}
