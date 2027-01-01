// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the contents of an activity file into an activity of this app. What the file does not say
 * stays unknown.
 */

import { getSport, type SportId } from '$lib/shared-kernel/sports';
import { swimDetails, type SwimDetails, type SwimLength } from '$lib/shared-kernel/swim';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { bestMeanPower, everySecond } from '$lib/shared-kernel/load-math';
import type { ImportEntry, ImportedSample, TrackPoint, TrackSegment } from '../model';
import { segmentSpeeds } from './track-speed';

/** One decoded FIT record; missing measurements stay null. */
export interface FitImportSample {
	/** The moment, in Unix milliseconds. */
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
}
/** The FIT subset the import consumes; structurally compatible with the shared FIT codec. */
export interface FitImportInput {
	/** The start, in Unix milliseconds. */
	startedAt: number | null;
	/** The readings, oldest first. */
	samples: readonly FitImportSample[];
	/** Swims only: one length of the pool, in metres. */
	poolLength?: number | null;
	/** Swims only: every length and rest, in order. */
	lengths?: readonly SwimLength[];
	/** Swims only: the whole distance in metres. */
	distanceM?: number | null;
	/** Swims only: the whole time in seconds, rest included. */
	durationSeconds?: number | null;
}
/** One decoded GPX track point. */
export interface GpxImportPoint {
	lat: number;
	lng: number;
	/** Height in metres. */
	alt: number | null;
	/** The moment, in Unix milliseconds. */
	time: number | null;
	/** Extension readings; absent when the file did not measure them. */
	hr?: number;
	/** Turns of the pedals, or steps, per minute. */
	cadence?: number;
	/** Watts. */
	power?: number;
}
/** The GPX subset the import consumes; structurally compatible with the shared GPX codec. */
export interface GpxImportInput {
	/** The stretches, in order. */
	segments: readonly (readonly GpxImportPoint[])[];
}

/** A strap without skin contact writes 0; no heart beats at 0, so nothing was measured. */
const heartRate = (value: number | null | undefined) => value || null;

/** The 20-minute best of the samples, by the same rules as the analysis power curve. */
const twentyMinutes = (samples: readonly ImportedSample[]) =>
	bestMeanPower(everySecond(samples.map(({ at, power }) => ({ at, value: power }))), 1200);

/** A sample without a position ends the open GPS segment; the path keeps its gap. */
function importedFromSamples(
	filename: string,
	sport: SportId,
	startedAt: number,
	samples: FitImportInput['samples'],
	swim?: SwimDetails,
	endedAtOverride?: number
): ImportEntry {
	const imported: ImportedSample[] = [];
	const segments: TrackSegment[] = [];
	let points: TrackPoint[] = [];
	let endedAt = endedAtOverride ?? startedAt;
	for (const sample of samples) {
		endedAt = Math.max(endedAt, sample.at);
		imported.push({
			at: sample.at,
			power: sample.power,
			speedMps: sample.speed,
			grade: null,
			hr: heartRate(sample.hr),
			cadence: sample.cadence
		});
		if (sample.lat === null || sample.lng === null) {
			if (points.length) segments.push({ points });
			points = [];
			continue;
		}
		points.push({
			lat: sample.lat,
			lng: sample.lng,
			at: sample.at,
			elevation: sample.alt,
			accuracy: null,
			speedMps: sample.speed,
			paused: false,
			grade: null
		});
	}
	if (points.length) segments.push({ points });
	return {
		ok: true,
		activity: {
			filename,
			sport,
			startedAt,
			endedAt,
			samples: imported,
			segments,
			twentyMinuteWatts: twentyMinutes(imported),
			...(swim && { swim })
		}
	};
}

/** The most seconds one swim may last here; a damaged file must not fill the memory. */
const MAX_SWIM_SECONDS = 86_400;

/** One length on the clock of the swim: the seconds it covers and how fast it went. */
type SwumLength = Readonly<{ from: number; to: number; speed: number }>;

/**
 * Puts the swum lengths on whole seconds since the start. Watches round their times, so a length
 * may begin a moment before the one before it ended: it then starts where that one stopped. Its
 * speed comes from its own measured time. A rest, or a length without a time or a distance, has
 * no speed.
 */
function swumLengths(lengths: readonly SwimLength[], startedAt: number) {
	const swum: SwumLength[] = [];
	let cursor = 0;
	for (const length of lengths) {
		const from =
			length.startedAt === null
				? cursor
				: Math.max(cursor, Math.round((length.startedAt - startedAt) / 1000));
		const seconds =
			length.seconds ??
			(length.startedAt !== null && length.endedAt !== null
				? (length.endedAt - length.startedAt) / 1000
				: null);
		if (seconds === null || seconds <= 0) continue;
		const to = Math.max(from, Math.round(from + seconds));
		if (!length.rest && length.metres !== null && length.metres > 0)
			swum.push({ from, to, speed: length.metres / seconds });
		cursor = to;
	}
	return { swum, seconds: cursor };
}

/** Build one-second speed samples when a swim FIT file contains lengths but no record samples. */
function synthesizedSwim(
	activity: FitImportInput,
	details: SwimDetails
): Result<{ startedAt: number; endedAt: number; samples: FitImportSample[] }> {
	const startedAt =
		activity.startedAt ??
		details.lengths.find((length) => length.startedAt !== null)?.startedAt ??
		null;
	if (startedAt === null) return err('The swim has no start time.');
	const { distanceM, durationSeconds } = details;
	const whole =
		distanceM !== null && distanceM > 0 && durationSeconds !== null && durationSeconds > 0
			? Math.round(durationSeconds)
			: 0;
	const { swum, seconds } = details.lengths.length
		? swumLengths(details.lengths, startedAt)
		: { swum: [{ from: 0, to: whole, speed: distanceM! / durationSeconds! }], seconds: whole };
	if (!seconds || !swum.length) return err('The swim has no measurable lengths or duration.');
	if (seconds > MAX_SWIM_SECONDS) return err('The swim lasts longer than a day.');
	const samples: FitImportSample[] = Array.from({ length: seconds }, (_, second) => ({
		at: startedAt + second * 1000,
		power: null,
		hr: null,
		cadence: null,
		speed: null,
		lat: null,
		lng: null,
		alt: null
	}));
	for (const { from, to, speed } of swum)
		for (let second = from; second < to; second++) samples[second].speed = speed;
	return ok({ startedAt, endedAt: startedAt + seconds * 1000, samples });
}

/**
 * A pool watch may record heart rate every second while it counts lengths: those records then
 * have no speed of their own, and get the speed of the length they fall in.
 */
function withLengthSpeeds(
	samples: FitImportInput['samples'],
	lengths: readonly SwimLength[],
	startedAt: number
): FitImportInput['samples'] {
	if (!lengths.length || samples.some((sample) => sample.speed !== null)) return samples;
	const { swum } = swumLengths(lengths, startedAt);
	let index = 0;
	return samples.map((sample) => {
		const second = (sample.at - startedAt) / 1000;
		while (index < swum.length && swum[index].to <= second) index++;
		const length = swum[index];
		return length && length.from <= second ? { ...sample, speed: length.speed } : sample;
	});
}

/**
 * Normalize one decoded FIT activity. The file's own start wins over the first sample;
 * a file without samples is refused rather than stored as an empty activity.
 */
export function importedFromFit(
	filename: string,
	sport: SportId,
	activity: FitImportInput
): ImportEntry {
	const details = sport === 'swim' ? swimDetails(activity) : undefined;
	if (details && !activity.samples.length) {
		const synthesized = synthesizedSwim(activity, details);
		if (!synthesized.ok) return { ok: false, kind: 'failed', filename, reason: synthesized.error };
		return importedFromSamples(
			filename,
			sport,
			synthesized.value.startedAt,
			synthesized.value.samples,
			details,
			synthesized.value.endedAt
		);
	}
	if (!activity.samples.length)
		return { ok: false, kind: 'failed', filename, reason: 'The FIT file has no samples.' };
	const startedAt = activity.startedAt ?? activity.samples[0].at;
	return importedFromSamples(
		filename,
		sport,
		startedAt,
		details ? withLengthSpeeds(activity.samples, details.lengths, startedAt) : activity.samples,
		details
	);
}

/**
 * Normalize one decoded GPX activity. A point without a timestamp is a failure because a
 * track point's time cannot be invented. Sensor readings from the points' extensions
 * (heart rate, cadence, power) become samples when the file measured any of them; a
 * point missing one keeps it null. Analysis needs strictly increasing sample times, so a
 * point repeating or preceding the last sampled time adds no sample. These files hold no
 * speed. In sports trained by pace, such as running, it is worked out from the path, because
 * the training load needs it; other sports keep null speed. The track itself keeps what the
 * file said, and the grade is worked out later from the track.
 */
export function importedFromGpx(
	filename: string,
	sport: SportId,
	route: GpxImportInput
): ImportEntry {
	const segments: TrackSegment[] = [];
	const samples: ImportedSample[] = [];
	/** Whether effort in this sport is judged by pace; the app then needs a speed. */
	const known = getSport(sport);
	const byPace = known.ok && known.value.unit === 'pace';
	let measured = false;
	let lastSampleAt = -Infinity;
	let startedAt: number | null = null;
	let endedAt = 0;
	for (const [index, segment] of route.segments.entries()) {
		const points: TrackPoint[] = [];
		for (const point of segment) {
			if (point.time === null)
				return {
					ok: false,
					kind: 'failed',
					filename,
					reason: `The GPX file has track points without timestamps in segment ${index + 1}.`
				};
			startedAt ??= point.time;
			endedAt = Math.max(endedAt, point.time);
			points.push({
				lat: point.lat,
				lng: point.lng,
				at: point.time,
				elevation: point.alt,
				accuracy: null,
				speedMps: null,
				paused: false,
				grade: null
			});
		}
		const speeds = byPace ? segmentSpeeds(sport, points) : [];
		for (const [i, point] of segment.entries()) {
			const { at } = points[i];
			if (at <= lastSampleAt) continue;
			lastSampleAt = at;
			const sample: ImportedSample = {
				at,
				power: point.power ?? null,
				speedMps: speeds[i] ?? null,
				grade: null,
				hr: heartRate(point.hr),
				cadence: point.cadence ?? null
			};
			measured ||= [sample.power, sample.speedMps, sample.hr, sample.cadence].some(
				(value) => value !== null
			);
			samples.push(sample);
		}
		if (points.length) segments.push({ points });
	}
	if (!segments.length)
		return { ok: false, kind: 'failed', filename, reason: 'The GPX file has no track points.' };
	return {
		ok: true,
		activity: {
			filename,
			sport,
			startedAt: startedAt!,
			endedAt,
			samples: measured ? samples : [],
			segments,
			twentyMinuteWatts: measured ? twentyMinutes(samples) : null
		}
	};
}
