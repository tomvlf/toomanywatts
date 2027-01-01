// SPDX-License-Identifier: Apache-2.0
/**
 * @file Prepares an activity for sending: puts the readings and the GPS positions of each second
 * together.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { getSport, type SportId } from '$lib/shared-kernel/sports';

/** One recorded second, as Analysis stores it: epoch milliseconds, null when not measured. */
export type UploadSample = Readonly<{
	/** The moment. */
	at: number;
	/** Watts. */
	power: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Metres per second. */
	speedMps: number | null;
}>;

/** One GPS point of the activity's track, if it has one. */
export type UploadPosition = Readonly<{
	/** The moment, in Unix milliseconds. */
	at: number;
	lat: number;
	lng: number;
	/** Height in metres. */
	elevation: number | null;
}>;

/** Everything an upload reads about one local activity, gathered from Analysis and Outdoor. */
export type UploadSource = Readonly<{
	/** The unique name of the activity. */
	id: ID;
	sport: SportId;
	/** The start, in Unix milliseconds. */
	startedAt: number;
	/** Whether it came from the simulator; those are never sent. */
	simulated: boolean;
	typed?: boolean;
	/** The readings. */
	samples: readonly UploadSample[];
	/** The GPS positions. */
	positions: readonly UploadPosition[];
}>;

/** The file content in the shape the FIT codec encodes; names match the formats library. */
export type FitActivity = Readonly<{
	sport: SportId;
	/** The start, in Unix milliseconds. */
	startedAt: number;
	/** One row per second. */
	samples: {
		/** The moment. */
		at: number;
		/** Watts. */
		power: number | null;
		/** Heartbeats per minute. */
		hr: number | null;
		/** Turns of the pedals, or steps, per minute. */
		cadence: number | null;
		/** Metres per second. */
		speed: number | null;
		/** Latitude in degrees. */
		lat: number | null;
		/** Longitude in degrees. */
		lng: number | null;
		/** Height in metres. */
		alt: number | null;
	}[];
	/** Always empty: the app sends no laps. */
	laps: never[];
}>;

/** A GPS point counts for a sample only when it is this recent; older ones mean no position. */
export const POSITION_MAX_AGE_MS = 2000;

/**
 * Join an activity's samples with its track's positions into one file's records. Each sample
 * takes the latest point at most two seconds older than it; without one its position stays
 * null rather than being interpolated. A simulated ride, a sport the FIT file cannot carry
 * (`uploadable`, from the encoder) or an activity without samples is refused with the reason.
 */
export function toFitActivity(
	source: UploadSource,
	uploadable: readonly SportId[]
): Result<FitActivity> {
	if (source.simulated) return err('Simulated rides are not uploaded.');
	if (source.typed) return err('Typed activities are not uploaded.');
	if (!uploadable.includes(source.sport))
		return err(
			`${sportName(source.sport, 'Activities in this sport')} can't be uploaded yet: the FIT file has no sport code for them.`
		);
	if (!source.samples.length) return err('This activity has no recorded samples to upload.');
	const positions = [...source.positions].sort((a, b) => a.at - b.at);
	let next = 0;
	/** A FIT file counts whole seconds, while a ride starts at any millisecond. */
	const second = (at: number) => Math.floor(at / 1000) * 1000;
	let last = -Infinity;
	const samples = source.samples.flatMap((sample) => {
		const at = second(sample.at);
		// Timer jitter can put two readings in one second; the file keeps the first.
		if (at === last) return [];
		last = at;
		while (next < positions.length && positions[next].at <= sample.at) next++;
		const point = positions[next - 1];
		const fresh = point && sample.at - point.at <= POSITION_MAX_AGE_MS ? point : null;
		return {
			at,
			power: sample.power,
			hr: sample.hr,
			cadence: sample.cadence,
			speed: sample.speedMps,
			lat: fresh?.lat ?? null,
			lng: fresh?.lng ?? null,
			alt: fresh?.elevation ?? null
		};
	});
	return ok({ sport: source.sport, startedAt: second(source.startedAt), samples, laps: [] });
}

/** A sport's label as a plural, e.g. "Rides"; `fallback` when the registry does not know it. */
function sportName(sport: SportId, fallback: string): string {
	const found = getSport(sport);
	return found.ok ? `${found.value.label}s` : fallback;
}

/** The name Intervals.icu shows for an uploaded activity, after the sport's own label. */
export const uploadName = (sport: SportId): string => {
	const found = getSport(sport);
	return `Too Many Watts ${found.ok ? found.value.label.toLowerCase() : 'activity'}`;
};
