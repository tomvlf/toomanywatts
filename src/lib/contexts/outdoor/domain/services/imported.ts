// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the contents of an activity file into an activity of this app. What the file does not say
 * stays unknown.
 */

import type { SportId } from '$lib/shared-kernel/sports';
import { bestMeanPower, everySecond } from '$lib/shared-kernel/load-math';
import type { ImportEntry, ImportedSample, TrackPoint, TrackSegment } from '../model';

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
	samples: FitImportInput['samples']
): ImportEntry {
	const imported: ImportedSample[] = [];
	const segments: TrackSegment[] = [];
	let points: TrackPoint[] = [];
	let endedAt = startedAt;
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
			twentyMinuteWatts: twentyMinutes(imported)
		}
	};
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
	if (!activity.samples.length)
		return { ok: false, kind: 'failed', filename, reason: 'The FIT file has no samples.' };
	return importedFromSamples(
		filename,
		sport,
		activity.startedAt ?? activity.samples[0].at,
		activity.samples
	);
}

/**
 * Normalize one decoded GPX activity. A point without a timestamp is a failure because a
 * track point's time cannot be invented. Sensor readings from the points' extensions
 * (heart rate, cadence, power) become samples when the file measured any of them; a
 * point missing one keeps it null. Analysis needs strictly increasing sample times, so a
 * point repeating or preceding the last sampled time adds no sample. Speed is never
 * derived from positions: a GPX sample keeps null speed and grade, like the file.
 */
export function importedFromGpx(
	filename: string,
	sport: SportId,
	route: GpxImportInput
): ImportEntry {
	const segments: TrackSegment[] = [];
	const samples: ImportedSample[] = [];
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
			if (point.time > lastSampleAt) {
				lastSampleAt = point.time;
				/** A reading, or null when the file does not have it. */
				const reading = (value: number | undefined) => value ?? null;
				const sample: ImportedSample = {
					at: point.time,
					power: reading(point.power),
					speedMps: null,
					grade: null,
					hr: heartRate(point.hr),
					cadence: reading(point.cadence)
				};
				measured ||= sample.power !== null || sample.hr !== null || sample.cadence !== null;
				samples.push(sample);
			}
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
