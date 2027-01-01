// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads and writes FIT, the file most bike computers and watches make. The file is a stream of
 * numbered fields; this turns it into plain readings per moment, and back for an upload.
 */

import FitParser, { type ParsedFit } from 'fit-file-parser';
import { FitBaseType, FitEncoder, type FitEncoderField } from 'fit-file-parser/encoder';
import type { SportId } from '$lib/shared-kernel/sports';
import type { SwimLength } from '$lib/shared-kernel/swim';
import { FIT_SPORT_CODES } from './fit-sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { collectBytes, FORMAT_LIMITS } from './limits';

/** Unix milliseconds, watts, bpm, rpm, m/s, degrees and metres; absent measurements stay null. */
export interface ActivitySample {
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
	lat: number | null;
	lng: number | null;
	/** Height in metres. */
	alt: number | null;
}

/** One lap as the device marked it; null when the file has no valid time for it. */
export interface ActivityLap {
	/** Unix milliseconds. */
	startedAt: number | null;
	/** Unix milliseconds. */
	endedAt: number | null;
}

export type { SwimLength } from '$lib/shared-kernel/swim';

/**
 * One recorded activity in a device-neutral shape instead of raw FIT messages. The Strava
 * import hands it to the outdoor context, which stores it; encodeFit writes it back out.
 * Sport is null unless the file says cycling, running, swimming or rowing.
 */
export interface ParsedActivity {
	sport: SportId | null;
	/** The session's sub-sport as a display kind; null when generic or unrecognized. */
	kind?: ActivityKind | null;
	/** The start in Unix milliseconds; null when the file does not say. */
	startedAt: number | null;
	/** The readings, oldest first. */
	samples: ActivitySample[];
	/** The laps the rider or the device marked. */
	laps: ActivityLap[];
	/** Swims only: one length of the pool, in metres. */
	poolLength?: number | null;
	/** Swims only: every length and rest the watch counted, in order. */
	lengths?: SwimLength[];
	/** Swims only: the whole distance in metres. */
	distanceM?: number | null;
	/** Swims only: the whole time in seconds, rest included. */
	durationSeconds?: number | null;
}

/** FIT sub-sports that name a kind of ride or run; every other one stays null. */
const SUB_SPORT_KINDS: Readonly<Record<string, ActivityKind>> = {
	road: 'road',
	street: 'road',
	mountain: 'mtb',
	downhill: 'mtb',
	mountain_enduro: 'mtb',
	mountain_downhill: 'mtb',
	enduro: 'mtb',
	gravel_cycling: 'gravel',
	cyclocross: 'gravel',
	mixed_surface: 'gravel',
	e_bike_fitness: 'ebike',
	e_bike_mountain: 'ebike',
	e_bike_enduro: 'ebike',
	indoor_cycling: 'indoor',
	spin: 'indoor',
	virtual_activity: 'indoor',
	treadmill: 'indoor',
	indoor_running: 'indoor',
	trail: 'trail',
	lap_swimming: 'pool',
	open_water: 'open-water',
	indoor_rowing: 'indoor'
};

/** The display kind a FIT session's sub-sport names; null for generic or unknown ones. */
export const subSportKind = (subSport: unknown): ActivityKind | null =>
	typeof subSport === 'string' ? (SUB_SPORT_KINDS[subSport] ?? null) : null;

/** A real number, or null when the file has none. */
const finite = (value: number | undefined): number | null =>
	value !== undefined && Number.isFinite(value) ? value : null;
/** A sensor reading, or null when there is none or it is below zero, which no sensor can measure. */
const reading = (value: number | undefined): number | null => {
	const measured = finite(value);
	return measured !== null && measured >= 0 ? measured : null;
};
/** A valid moment in Unix milliseconds, or null. */
const timestamp = (value: Date | undefined): number | null =>
	value instanceof Date && Number.isFinite(value.getTime()) ? value.getTime() : null;

/** The parts only a swim has; what the file did not measure is left out. */
const swimParts = (
	poolLength: number | null,
	lengths: SwimLength[],
	distanceM: number | null,
	durationSeconds: number | null
) => ({
	...(poolLength !== null && { poolLength }),
	...(lengths.length && { lengths }),
	...(distanceM !== null && { distanceM }),
	...(durationSeconds !== null && { durationSeconds })
});

/**
 * Turn the decoder's output into a ParsedActivity, or refuse the whole file. A file with
 * several sessions, no records or time running backwards is an error, not a partial import.
 * One impossible reading, such as a place past the North Pole, does not cost the whole ride:
 * that reading becomes "not measured", like a sensor that dropped out for a moment.
 */
function normalize(data: ParsedFit): Result<ParsedActivity> {
	if ((data.sessions?.length ?? 0) > 1)
		return err('Multi-session FIT activities must be imported separately.');
	const session = data.sessions?.[0];
	const records = data.records ?? [];
	const poolLength = finite(session?.pool_length);
	const swim = session?.sport === 'swimming';
	const lengths: SwimLength[] = (data.lengths ?? []).map((length) => {
		const rest = length.length_type !== 'active';
		const seconds = finite(length.total_elapsed_time ?? length.total_timer_time);
		const speed = finite(length.avg_speed);
		// The speed in the file is rounded, so the pool's own length is the exact distance.
		const swum = poolLength ?? (speed !== null && seconds !== null ? speed * seconds : null);
		return {
			startedAt: timestamp(length.start_time),
			endedAt: timestamp(length.timestamp),
			seconds,
			metres: rest ? 0 : swum,
			strokes: finite(length.total_strokes),
			rest
		};
	});
	const sessionDistance = finite(session?.total_distance);
	// Only a swim may come without records: a pool watch can keep just lengths or a total.
	const measured = records.length || (swim && (lengths.length || sessionDistance !== null));
	if (!measured || Math.max(records.length, lengths.length) > FORMAT_LIMITS.points)
		return err('FIT needs 1 to 5,000,000 timestamped records or swim lengths.');
	const samples: ActivitySample[] = [];
	for (const record of records) {
		const at = timestamp(record.timestamp);
		if (at === null) return err('FIT record has no valid timestamp.');
		if (samples.length > 0 && at < samples[samples.length - 1].at)
			return err('FIT has unordered timestamps.');
		const lat = finite(record.position_lat);
		const lng = finite(record.position_long);
		/** False when the place cannot exist on Earth; then neither number can be trusted. */
		const onEarth = Math.abs(lat ?? 0) <= 90 && Math.abs(lng ?? 0) <= 180;
		samples.push({
			at,
			power: reading(record.power),
			hr: reading(record.heart_rate),
			cadence: reading(record.cadence),
			speed: reading(record.enhanced_speed ?? record.speed),
			lat: onEarth ? lat : null,
			lng: onEarth ? lng : null,
			alt: finite(record.enhanced_altitude ?? record.altitude)
		});
	}
	const lengthDistance =
		lengths.length && lengths.every((length) => length.metres !== null)
			? lengths.reduce((sum, length) => sum + (length.metres ?? 0), 0)
			: null;
	const startedAt = timestamp(session?.start_time) ?? lengths[0]?.startedAt ?? null;
	const endedAt =
		timestamp(session?.timestamp) ?? lengths.at(-1)?.endedAt ?? samples.at(-1)?.at ?? null;
	const durationSeconds =
		finite(session?.total_elapsed_time ?? session?.total_timer_time) ??
		(startedAt !== null && endedAt !== null ? (endedAt - startedAt) / 1000 : null);
	return ok({
		sport:
			session?.sport === 'cycling'
				? 'ride'
				: session?.sport === 'running'
					? 'run'
					: swim
						? 'swim'
						: session?.sport === 'rowing'
							? 'row'
							: null,
		kind: subSportKind(session?.sub_sport),
		startedAt,
		samples,
		laps: (data.laps ?? []).map((lap) => ({
			startedAt: timestamp(lap.start_time),
			endedAt: timestamp(lap.timestamp)
		})),
		...(swim && swimParts(poolLength, lengths, lengthDistance ?? sessionDistance, durationSeconds))
	});
}

/**
 * Read a FIT activity file (Garmin, Wahoo, Zwift and most head units) into a ParsedActivity.
 * Bytes parse synchronously; a stream is first collected within the 256 MiB input limit.
 * Strict decoding: a damaged file is an error, never a guessed ride. Absent readings stay
 * null. The Strava import (`decodeStravaFile` in strava.ts) calls this for `.fit` and
 * `.fit.gz` entries inside the outdoor context's codec worker, so the main thread never decodes.
 */
export function parseFit(bytes: Uint8Array): Result<ParsedActivity>;
/** The same, for a file that is read piece by piece. */
export function parseFit(input: ReadableStream<Uint8Array>): Promise<Result<ParsedActivity>>;
/** Picks the right way to read: a whole file at once, or piece by piece. */
export function parseFit(
	input: Uint8Array | ReadableStream<Uint8Array>
): Result<ParsedActivity> | Promise<Result<ParsedActivity>> {
	if (!(input instanceof Uint8Array))
		return collectBytes(input).then((result) => (result.ok ? parseFit(result.value) : result));
	if (input.byteLength > FORMAT_LIMITS.inputBytes)
		return err('FIT exceeds the 256 MiB input limit.');
	try {
		let result: Result<ParsedActivity> = err('FIT decoder did not return an activity.');
		new FitParser({
			force: false,
			strict: true,
			mode: 'list',
			speedUnit: 'm/s',
			lengthUnit: 'm'
		}).parse(new Uint8Array(input).buffer, (error, data) => {
			result = error || !data ? err(`Invalid FIT: ${error ?? 'no decoded data'}`) : normalize(data);
		});
		return result;
	} catch (error) {
		return err(`Invalid FIT: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** One value as the FIT encoder wants it: its field number, type, value and size in bytes. */
function field(
	number: number,
	baseType: FitBaseType,
	value: number,
	size: number
): FitEncoderField {
	return { number, baseType, value, size };
}

/**
 * A moment as FIT stores it: whole seconds since 31 December 1989. Refuses what FIT cannot store.
 */
function timeField(number: number, at: number): FitEncoderField {
	if (!Number.isSafeInteger(at) || at % 1000)
		throw new RangeError('FIT timestamps must be whole Unix seconds in milliseconds.');
	const value = FitEncoder.toFitTimestamp(new Date(at));
	if (value === 0xffffffff) throw new RangeError('FIT timestamp is reserved as missing.');
	return field(number, FitBaseType.Uint32, value, 4);
}

/**
 * Add one reading to a record. A missing reading adds nothing, so it stays missing in the file; one
 * that FIT cannot hold is refused.
 */
function measurement(
	fields: FitEncoderField[],
	number: number,
	value: number | null,
	baseType: FitBaseType,
	size: number,
	min: number,
	max: number,
	scale = 1,
	offset = 0
): void {
	if (value === null) return;
	if (!Number.isFinite(value) || value < min || value > max)
		throw new RangeError(`FIT field ${number} is outside its supported range.`);
	fields.push(field(number, baseType, Math.round((value + offset) * scale), size));
}

/** Encode the normalized subset only, not a lossless copy of device/developer metadata. */
export function encodeFit(activity: ParsedActivity): Result<Uint8Array> {
	try {
		const startedAt = activity.startedAt;
		const lengths = activity.lengths ?? [];
		const swimSummary =
			activity.sport === 'swim' &&
			(lengths.length > 0 || activity.distanceM != null || activity.durationSeconds != null);
		if (
			!Object.hasOwn(FIT_SPORT_CODES, activity.sport ?? '') ||
			startedAt === null ||
			(!activity.samples.length && !swimSummary) ||
			activity.samples.length > FORMAT_LIMITS.points ||
			lengths.length > FORMAT_LIMITS.points ||
			activity.laps.length > FORMAT_LIMITS.points
		)
			return err('FIT export needs a known sport, a start time and samples or a swim summary.');
		const encoder = new FitEncoder();
		encoder.writeMessage(0, [
			field(0, FitBaseType.Enum, 4, 1),
			field(1, FitBaseType.Uint16, 255, 2),
			timeField(4, startedAt)
		]);
		let previous = startedAt;
		for (const sample of activity.samples) {
			if (sample.at < previous) return err('FIT samples must follow the activity start in order.');
			previous = sample.at;
			const fields = [timeField(253, sample.at)];
			measurement(fields, 7, sample.power, FitBaseType.Uint16, 2, 0, 65534);
			measurement(fields, 3, sample.hr, FitBaseType.Uint8, 1, 0, 254);
			measurement(fields, 4, sample.cadence, FitBaseType.Uint8, 1, 0, 254);
			measurement(fields, 73, sample.speed, FitBaseType.Uint32, 4, 0, 4294967.294, 1000);
			measurement(fields, 0, sample.lat, FitBaseType.Sint32, 4, -90, 90, 2 ** 31 / 180);
			measurement(fields, 1, sample.lng, FitBaseType.Sint32, 4, -180, 179.9999998, 2 ** 31 / 180);
			measurement(fields, 78, sample.alt, FitBaseType.Uint32, 4, -500, 858992958.8, 5, 500);
			encoder.writeMessage(20, fields);
		}
		for (const [index, length] of lengths.entries()) {
			const fields: FitEncoderField[] = [];
			if (length.startedAt !== null) {
				if (length.startedAt < startedAt) return err('FIT length starts before the activity.');
				fields.push(timeField(2, length.startedAt));
				previous = Math.max(previous, length.startedAt);
			}
			if (length.seconds !== null) {
				if (length.seconds < 0) return err('FIT length duration cannot be negative.');
				measurement(fields, 3, length.seconds, FitBaseType.Uint32, 4, 0, 4294967.294, 1000);
			}
			measurement(fields, 5, length.strokes, FitBaseType.Uint16, 2, 0, 65534);
			if (length.metres !== null && length.seconds !== null && length.seconds > 0)
				measurement(
					fields,
					6,
					length.metres / length.seconds,
					FitBaseType.Uint16,
					2,
					0,
					65.534,
					1000
				);
			fields.push(field(12, FitBaseType.Enum, length.rest ? 0 : 1, 1));
			if (length.endedAt !== null) {
				if (length.endedAt < (length.startedAt ?? startedAt))
					return err('FIT length ends before it starts.');
				fields.push(timeField(253, length.endedAt));
				previous = Math.max(previous, length.endedAt);
			}
			measurement(fields, 254, index, FitBaseType.Uint16, 2, 0, 65534);
			encoder.writeMessage(101, fields);
		}
		if (activity.durationSeconds !== null && activity.durationSeconds !== undefined) {
			if (!Number.isFinite(activity.durationSeconds) || activity.durationSeconds < 0)
				return err('FIT duration cannot be negative.');
			previous = Math.max(previous, startedAt + activity.durationSeconds * 1000);
		}
		for (const lap of activity.laps) {
			if (
				lap.startedAt === null ||
				lap.endedAt === null ||
				lap.startedAt < startedAt ||
				lap.endedAt < lap.startedAt ||
				lap.endedAt > previous
			)
				return err('FIT lap needs start/end timestamps inside the activity.');
			encoder.writeMessage(19, [timeField(2, lap.startedAt), timeField(253, lap.endedAt)]);
		}
		const session = [
			timeField(2, startedAt),
			timeField(253, previous),
			field(5, FitBaseType.Enum, FIT_SPORT_CODES[activity.sport!], 1)
		];
		const subSport =
			activity.sport === 'row' && activity.kind === 'indoor'
				? 14
				: activity.kind === 'pool'
					? 17
					: activity.kind === 'open-water'
						? 18
						: null;
		if (subSport !== null) session.push(field(6, FitBaseType.Enum, subSport, 1));
		measurement(
			session,
			7,
			activity.durationSeconds ?? null,
			FitBaseType.Uint32,
			4,
			0,
			4294967.294,
			1000
		);
		const lengthDistance =
			lengths.length && lengths.every((length) => length.metres !== null)
				? lengths.reduce((sum, length) => sum + (length.metres ?? 0), 0)
				: null;
		measurement(
			session,
			9,
			activity.distanceM ?? lengthDistance,
			FitBaseType.Uint32,
			4,
			0,
			42949672.94,
			100
		);
		measurement(session, 44, activity.poolLength ?? null, FitBaseType.Uint16, 2, 0, 655.34, 100);
		if (lengths.length) {
			measurement(session, 33, lengths.length, FitBaseType.Uint16, 2, 0, 65534);
			measurement(
				session,
				47,
				lengths.filter((length) => !length.rest).length,
				FitBaseType.Uint16,
				2,
				0,
				65534
			);
		}
		encoder.writeMessage(18, session);
		encoder.writeMessage(34, [timeField(253, previous), field(1, FitBaseType.Uint16, 1, 2)]);
		const bytes = encoder.close();
		return bytes.length <= FORMAT_LIMITS.inputBytes
			? ok(bytes)
			: err('Encoded FIT exceeds the 256 MiB limit.');
	} catch (error) {
		return err(`FIT export failed: ${error instanceof Error ? error.message : String(error)}`);
	}
}
