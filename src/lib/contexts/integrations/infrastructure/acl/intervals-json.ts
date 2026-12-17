// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { IntervalsAthlete } from '../../domain/model';
import type { UploadReceipt } from '../../domain/ports';

/** Intervals.icu IDs arrive as strings ("i1234") or numbers; anything else is malformed. */
const id = (value: unknown): string | null =>
	typeof value === 'string' && value.trim()
		? value.trim()
		: typeof value === 'number' && Number.isSafeInteger(value)
			? String(value)
			: null;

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
