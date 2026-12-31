// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the answers of Intervals.icu. Anything that does not look as expected is left out instead
 * of guessed.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { IntervalsAthlete } from '../../domain/model';
import type { UploadReceipt } from '../../domain/ports';
import { isDay, type Day, type RemoteActivity } from '../../domain/history';
import type { PlannedWorkout } from '../../domain/planned';
import type { Weighing } from '../../domain/weights';
import type { RemoteWellness } from '../../domain/wellness';

/** Intervals.icu IDs arrive as strings ("i1234") or numbers; anything else is malformed. */
const id = (value: unknown): string | null =>
	typeof value === 'string' && value.trim()
		? value.trim()
		: typeof value === 'number' && Number.isSafeInteger(value)
			? String(value)
			: null;

/** A value as a set of named fields, or null when it is something else. */
const record = (value: unknown): Record<string, unknown> | null =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;

/** `GET /athlete/0`: the key owner's `id` and `name`. */
export function parseAthlete(body: unknown): Result<IntervalsAthlete> {
	const row = record(body);
	const athleteId = id(row?.id);
	if (!row || !athleteId) return err('Intervals.icu sent an athlete without an ID.');
	const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : null;
	return ok({ id: athleteId, name });
}

/**
 * `POST /athlete/{id}/activities`: status 201 when a new activity was created, 200 when every
 * activity in the file was a duplicate. The created activity's ID is in `activities[0].id`, or
 * `id` in older replies.
 */
export function parseUploadReceipt(status: number, body: unknown): Result<UploadReceipt> {
	const row = record(body);
	if (!row) return err('Intervals.icu sent an unreadable upload reply.');
	const first = Array.isArray(row.activities) ? record(row.activities[0]) : null;
	return ok({ remoteId: id(first?.id) ?? id(row.id), created: status === 201 });
}

/** A text that is not empty, or null. */
const text = (value: unknown): string | null =>
	typeof value === 'string' && value.trim() ? value.trim() : null;

/**
 * `GET /athlete/{id}/activities`: keep rows with an ID and a local start; a row without them
 * cannot be imported or ordered, so it is dropped rather than guessed. Strava rows arrive as
 * stubs with little more than an ID and `source`, and are skipped later with that reason.
 */
export function parseActivities(body: unknown): Result<RemoteActivity[]> {
	if (!Array.isArray(body)) return err('Intervals.icu sent an unreadable activity list.');
	return ok(
		body.flatMap((value) => {
			const row = record(value);
			const activityId = id(row?.id);
			const startLocal = text(row?.start_date_local);
			if (!row || !activityId || !startLocal) return [];
			return [
				{
					id: activityId,
					startLocal,
					type: text(row.type),
					name: text(row.name),
					externalId: text(row.external_id),
					source: text(row.source),
					fileType: text(row.file_type)
				}
			];
		})
	);
}

/**
 * `GET /athlete/{id}/activities?oldest=…&fields=start_date_local`: the earliest local day in
 * the list, or null when the athlete has no activities. Rows without a readable day are
 * dropped rather than guessed.
 */
export function parseOldestActivityDay(body: unknown): Result<Day | null> {
	if (!Array.isArray(body)) return err('Intervals.icu sent an unreadable activity list.');
	const days = body
		.map((value) => text(record(value)?.start_date_local)?.slice(0, 10))
		.filter((day): day is Day => typeof day === 'string' && isDay(day))
		.sort();
	return ok(days.at(0) ?? null);
}

/** A number that is zero or more, or null. */
const count = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

/** `GET /athlete/{id}/events?category=WORKOUT`: rows without an ID or a day are dropped. */
export function parsePlannedWorkouts(body: unknown): Result<PlannedWorkout[]> {
	if (!Array.isArray(body)) return err('Intervals.icu sent an unreadable calendar.');
	return ok(
		body.flatMap((value) => {
			const row = record(value);
			const eventId = id(row?.id);
			const day = text(row?.start_date_local)?.slice(0, 10) ?? '';
			if (!row || !eventId || !isDay(day)) return [];
			return [
				{
					id: eventId,
					day,
					name: text(row.name) ?? 'Workout',
					type: text(row.type),
					movingSeconds: count(row.moving_time),
					load: count(row.icu_training_load),
					externalId: text(row.external_id),
					description: text(row.description)
				}
			];
		})
	);
}

/** `GET /athlete/{id}/sport-settings`: the FTP of the settings whose types include Ride. */
export function parseRideFtp(body: unknown): Result<number | null> {
	if (!Array.isArray(body)) return err('Intervals.icu sent unreadable sport settings.');
	for (const value of body) {
		const row = record(value);
		if (!row || !Array.isArray(row.types) || !row.types.includes('Ride')) continue;
		const ftp = count(row.ftp);
		return ok(ftp && ftp > 0 ? ftp : null);
	}
	return ok(null);
}

/** Any real number, or null. */
const measure = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * `GET /athlete/{id}/wellness` with `restingHR`, `hrv` (rMSSD, ms), `sleepSecs` and
 * `sleepScore`: one entry per day (its `id`) that has any of them. Ranges are Analysis's to
 * check; only numbers are kept here, and no subjective field is read.
 */
export function parseWellness(body: unknown): Result<RemoteWellness[]> {
	if (!Array.isArray(body)) return err('Intervals.icu sent unreadable wellness data.');
	return ok(
		body.flatMap((value) => {
			const row = record(value);
			const day = text(row?.id) ?? '';
			if (!row || !isDay(day)) return [];
			const reading = {
				day,
				restingHr: measure(row.restingHR),
				hrv: measure(row.hrv),
				sleepSeconds: measure(row.sleepSecs),
				sleepScore: measure(row.sleepScore)
			};
			const { restingHr, hrv, sleepSeconds, sleepScore } = reading;
			return [restingHr, hrv, sleepSeconds, sleepScore].some((v) => v !== null) ? [reading] : [];
		})
	);
}

/** `GET /athlete/{id}/wellness` with `weight`: every day (its `id`) with a positive one. */
export function parseWeights(body: unknown): Result<Weighing[]> {
	if (!Array.isArray(body)) return err('Intervals.icu sent unreadable wellness data.');
	return ok(
		body.flatMap((value) => {
			const row = record(value);
			const day = text(row?.id) ?? '';
			const kg = count(row?.weight);
			return isDay(day) && kg ? [{ day, kg }] : [];
		})
	);
}

/** The same reply: only its newest weighing. */
export function parseLatestWeight(body: unknown): Result<Weighing | null> {
	const weights = parseWeights(body);
	if (!weights.ok) return weights;
	return ok(
		weights.value.reduce<Weighing | null>(
			(latest, row) => (latest && latest.day >= row.day ? latest : row),
			null
		)
	);
}
