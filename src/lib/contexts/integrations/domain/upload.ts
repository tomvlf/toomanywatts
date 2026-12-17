// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';

/** One recorded second, as Analysis stores it: epoch milliseconds, null when not measured. */
export type UploadSample = Readonly<{
	at: number;
	power: number | null;
	hr: number | null;
	cadence: number | null;
	speedMps: number | null;
}>;

/** One GPS point of the activity's track, if it has one. */
export type UploadPosition = Readonly<{
	at: number;
	lat: number;
	lng: number;
	elevation: number | null;
}>;

/** Everything an upload reads about one local activity, gathered from Analysis and Outdoor. */
export type UploadSource = Readonly<{
	id: ID;
	sport: SportId;
	startedAt: number;
	simulated: boolean;
	samples: readonly UploadSample[];
	positions: readonly UploadPosition[];
}>;

/** The file content in the shape the FIT codec encodes; names match the formats library. */
export type FitActivity = Readonly<{
	sport: SportId;
	startedAt: number;
	samples: {
		at: number;
		power: number | null;
		hr: number | null;
		cadence: number | null;
		speed: number | null;
		lat: number | null;
		lng: number | null;
		alt: number | null;
	}[];
	laps: never[];
}>;

/** A GPS point counts for a sample only when it is this recent; older ones mean no position. */
export const POSITION_MAX_AGE_MS = 2000;
const UPLOADABLE: readonly SportId[] = ['ride', 'run'];

/**
 * Join an activity's samples with its track's positions into one file's records. Each sample
 * takes the latest point at most two seconds older than it; without one its position stays
 * null rather than being interpolated. A simulated ride, another sport or an activity
 * without samples is refused with the reason.
 */
export function toFitActivity(source: UploadSource): Result<FitActivity> {
	if (source.simulated) return err('Simulated rides are not uploaded.');
	if (!UPLOADABLE.includes(source.sport)) return err('Only rides and runs can be uploaded.');
	if (!source.samples.length) return err('This activity has no recorded samples to upload.');
	const positions = [...source.positions].sort((a, b) => a.at - b.at);
	let next = 0;
	const samples = source.samples.map((sample) => {
		while (next < positions.length && positions[next].at <= sample.at) next++;
		const point = positions[next - 1];
		const fresh = point && sample.at - point.at <= POSITION_MAX_AGE_MS ? point : null;
		return {
			at: sample.at,
			power: sample.power,
			hr: sample.hr,
			cadence: sample.cadence,
			speed: sample.speedMps,
			lat: fresh?.lat ?? null,
			lng: fresh?.lng ?? null,
			alt: fresh?.elevation ?? null
		};
	});
	return ok({ sport: source.sport, startedAt: source.startedAt, samples, laps: [] });
}

/** The name Intervals.icu shows for an uploaded activity. */
export const uploadName = (sport: SportId): string =>
	sport === 'run' ? 'Too Many Watts run' : 'Too Many Watts ride';
