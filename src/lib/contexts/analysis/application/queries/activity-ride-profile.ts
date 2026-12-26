// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a ride the athlete did outside into a road for the indoor trainer.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { resampleProfile, type ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import type { TrackRepository } from '$lib/contexts/outdoor/domain/ports';
import type { RecordingRepository } from '../../domain/ports';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import { altitudesAlong } from './climb-ride-profile';

/** The road of one saved activity as an indoor trainer rides it, from start to finish. */
export type ActivityRideProfile = Readonly<{
	/** The activity. */
	activityId: ID;
	/** Its name; null when it has none. */
	name: string | null;
	/** When it was, in Unix milliseconds; null when unknown. */
	recordedAt: number | null;
	/** Its length, in metres. */
	lengthM: number;
	/** The height along the road. */
	points: readonly ProfilePoint[];
}>;

/** Lets the screen draw and answer taps before the next step; a long ride is a lot of points. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Reads the GPS track of an activity and puts its heights on the shared 10 m grid. Nothing is stored:
 * the road is worked out again each time, so the activity is not kept twice. Fixes from a pause are
 * left out, because a GPS that stands still wanders and would add metres nobody rode.
 */
export const getActivityRideProfile =
	(deps: {
		/** The saved activities. */
		recordings: Pick<RecordingRepository, 'get'>;
		/** The saved GPS tracks. */
		tracks: Pick<TrackRepository, 'get'>;
	}) =>
	async (id: ID): Promise<Result<ActivityRideProfile>> => {
		try {
			const recording = await deps.recordings.get(id);
			if (!recording) return err('This activity is no longer stored.');
			const track = recording.trackId ? await deps.tracks.get(recording.trackId) : undefined;
			if (!track) return err('This activity has no GPS track to ride.');
			// Reading, measuring and the grid each stay under 50 ms on a slow phone; together they do not.
			await pause();
			const span = altitudesAlong(flattenTrack(track).filter((point) => !point?.paused));
			await pause();
			const points = span && resampleProfile(span.measured, span.lengthM);
			if (!points?.ok) return err('This activity has no measured elevation to ride.');
			return ok({
				activityId: id,
				name: recording.name?.trim() || null,
				recordedAt: recording.recordedAt ?? null,
				lengthM: Math.round(span!.lengthM * 10) / 10,
				points: points.value
			});
		} catch (error) {
			return err(`Cannot read the road of this activity: ${String(error)}`);
		}
	};
