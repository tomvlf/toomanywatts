// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads everything about one activity that is needed to send it.
 */

import { err, ok, type ID } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type {
	RecordingRepository,
	RecordingSamplesReader
} from '$lib/contexts/analysis/domain/ports';
import type { TrackRepository } from '$lib/contexts/outdoor/domain/ports';
import type { UploadPosition } from '../../domain/upload';
import type { UploadSourceReader } from '../../domain/ports';

/**
 * Gather one activity for upload from the stores that own it: the recording row and its
 * samples from Analysis, the GPS points from Outdoor's track. Nothing is written. A
 * recording whose track is gone uploads without positions rather than failing.
 */
export const uploadSourceReader = (deps: {
	/** The activities. */
	recordings: Pick<RecordingRepository, 'get'>;
	/** Their readings of every second. */
	samples: RecordingSamplesReader;
	/** Their GPS tracks. */
	tracks: Pick<TrackRepository, 'get'>;
}): UploadSourceReader => ({
	/** Everything needed to make the file for one activity. */
	async get(activityId: ID) {
		try {
			const recording = await deps.recordings.get(activityId);
			if (!recording) return ok(null);
			if (recording.typed) return err('Typed activities are not uploaded.');
			if (recording.recordedAt == null)
				return err('This activity has no start time, so it cannot be uploaded.');
			const samples = await deps.samples.get(activityId);
			if (!samples.ok) return samples;
			const track = recording.trackId ? await deps.tracks.get(recording.trackId) : undefined;
			const positions: UploadPosition[] = [];
			for (const segment of track?.segments ?? [])
				for (const point of segment.points)
					positions.push({
						at: point.at,
						lat: point.lat,
						lng: point.lng,
						elevation: point.elevation ?? null
					});
			return ok({
				id: activityId,
				sport: sportId(recording.sport),
				startedAt: recording.recordedAt,
				simulated: recording.simulated === true,
				typed: recording.typed === true,
				samples: (samples.value ?? []).map((sample) => ({
					at: sample.at,
					power: sample.power,
					hr: sample.hr,
					cadence: sample.cadence,
					speedMps: sample.speedMps
				})),
				positions
			});
		} catch (cause) {
			return err(`Cannot read the activity for upload: ${String(cause)}`);
		}
	}
});
