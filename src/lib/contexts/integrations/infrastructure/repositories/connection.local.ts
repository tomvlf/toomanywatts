// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredConnection, UploadRecord } from '../../domain/model';
import { isDay, type ImportState } from '../../domain/history';
import type { ConnectionStore, ImportStateStore, UploadLedger } from '../../domain/ports';

export const CONNECTION_KEY = 'tmw.intervals.connection';
export const UPLOADS_KEY = 'tmw.intervals.uploads';
export const IMPORT_KEY = 'tmw.intervals.import';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const time = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

function readJson<T>(
	storage: () => Storage | undefined,
	key: string,
	parse: (raw: unknown) => T
): Result<T> {
	try {
		const local = storage();
		if (!local) return err('Intervals.icu settings are unavailable: no local storage.');
		const raw = local.getItem(key);
		return ok(parse(raw === null ? null : JSON.parse(raw)));
	} catch (cause) {
		// A corrupt entry counts as absent: the athlete reconnects instead of being stuck.
		if (cause instanceof SyntaxError) return ok(parse(null));
		return err(`Intervals.icu settings are unavailable: ${String(cause)}`);
	}
}

function writeJson(storage: () => Storage | undefined, key: string, value: unknown): Result<void> {
	try {
		const local = storage();
		if (!local) return err('Intervals.icu settings are unavailable: no local storage.');
		if (value === null) local.removeItem(key);
		else local.setItem(key, JSON.stringify(value));
		return ok(undefined);
	} catch (cause) {
		return err(`Intervals.icu settings could not be saved: ${String(cause)}`);
	}
}

function parseConnection(raw: unknown): StoredConnection | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (!text(row.key) || !text(row.athleteId) || !time(row.connectedAt)) return null;
	return {
		key: row.key,
		athleteId: row.athleteId,
		athleteName: text(row.athleteName) ? row.athleteName : null,
		connectedAt: row.connectedAt,
		keyHint: text(row.keyHint) ? row.keyHint : row.key.slice(-4)
	};
}

function parseUploads(raw: unknown): UploadRecord[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((row: Record<string, unknown>) =>
		row &&
		text(row.activityId) &&
		text(row.athleteId) &&
		time(row.uploadedAt) &&
		(row.remoteId === null || text(row.remoteId))
			? [
					{
						activityId: row.activityId,
						athleteId: row.athleteId,
						remoteId: row.remoteId as string | null,
						uploadedAt: row.uploadedAt
					}
				]
			: []
	);
}

/**
 * The Intervals.icu key and link in localStorage: outside IndexedDB, so never in a backup,
 * and cleared by the local erase. A malformed entry reads as not connected.
 */
export function localConnectionStore(
	storage: () => Storage | undefined = browserStorage
): ConnectionStore {
	return {
		read: () => readJson(storage, CONNECTION_KEY, parseConnection),
		write: (connection) => writeJson(storage, CONNECTION_KEY, connection),
		clear: () => writeJson(storage, CONNECTION_KEY, null)
	};
}

/** Uploaded activity IDs beside the link; one row per activity and athlete. */
export function localUploadLedger(
	storage: () => Storage | undefined = browserStorage
): UploadLedger {
	return {
		list: () => readJson(storage, UPLOADS_KEY, parseUploads),
		record(upload) {
			const rows = readJson(storage, UPLOADS_KEY, parseUploads);
			if (!rows.ok) return rows;
			const kept = rows.value.filter(
				(row) => row.activityId !== upload.activityId || row.athleteId !== upload.athleteId
			);
			return writeJson(storage, UPLOADS_KEY, [...kept, upload]);
		}
	};
}

function parseImportState(raw: unknown): ImportState | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (
		!text(row.athleteId) ||
		!text(row.from) ||
		!isDay(row.from) ||
		!text(row.next) ||
		!isDay(row.next) ||
		!Array.isArray(row.seen)
	)
		return null;
	return { athleteId: row.athleteId, from: row.from, next: row.next, seen: row.seen.filter(text) };
}

/** Import progress beside the link; a damaged entry restarts the import, it never blocks it. */
export function localImportState(
	storage: () => Storage | undefined = browserStorage
): ImportStateStore {
	return {
		read: () => readJson(storage, IMPORT_KEY, parseImportState),
		write: (state) => writeJson(storage, IMPORT_KEY, state)
	};
}
