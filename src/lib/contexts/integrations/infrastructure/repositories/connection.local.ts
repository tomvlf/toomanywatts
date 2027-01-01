// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers everything about the link with Intervals.icu in the browser: the key, what was sent and
 * how far the import got. It is checked again when read, because anything in the browser's storage
 * can be damaged.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	credentialHint,
	type StoredConnection,
	type StoredCredential,
	type UploadRecord
} from '../../domain/model';
import { isDay, type ImportState } from '../../domain/history';
import type {
	ConnectionStore,
	ImportStateStore,
	PlannedStore,
	PlanSyncStore,
	RemoteFtp,
	RemoteFtpStore,
	SyncBudgetStore,
	SyncStatusStore,
	UploadLedger,
	WeightImportStore
} from '../../domain/ports';
import type { SyncStatus } from '../../domain/sync';
import type { SyncBudget } from '../../domain/sync-budget';
import type { PlanSyncState } from '../../domain/ports';
import type { WeightImport } from '../../domain/weights';
import type { PlannedCalendar, PlannedWorkout } from '../../domain/planned';

/**
 * The localStorage keys of the Intervals.icu connection, uploads, import progress and
 * planned workouts. Outside backups; erase clears them.
 */
export const CONNECTION_KEY = 'tmw.intervals.connection';
/** Where the list of sent activities is kept. */
export const UPLOADS_KEY = 'tmw.intervals.uploads';
/** Where the progress of the import is kept. */
export const IMPORT_KEY = 'tmw.intervals.import';
/** Where the planned workouts are kept. */
export const PLANNED_KEY = 'tmw.intervals.planned';
/** Where the result of the last sync is kept. */
export const SYNC_KEY = 'tmw.intervals.sync';
/** Where is remembered that the older weights are in. */
export const WEIGHTS_KEY = 'tmw.intervals.weights';
/** Where the last threshold power seen there is kept. */
export const FTP_KEY = 'tmw.intervals.ftp';
/** Where the last pushed or imported coach plan revision is kept. */
export const PLAN_SYNC_KEY = 'tmw.intervals.planSync';
/** Where the OAuth daily request budget is kept. */
export const SYNC_BUDGET_KEY = 'tmw.intervals.syncBudget';
/** The three things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/** Whether a value is a text that is not empty. */
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
/** Whether a value is a real number, such as a moment. */
const time = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

/** Read one entry; a damaged one counts as missing. */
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

/** Save one entry, or remove it when the value is null. */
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

/**
 * Check one stored credential. Entries saved before the credential union carry a bare
 * `key` field; they read as API-key connections so an app update never loses a link.
 */
function parseCredential(row: Record<string, unknown>): StoredCredential | null {
	const raw = row.credential;
	if (raw && typeof raw === 'object') {
		const credential = raw as Record<string, unknown>;
		if (credential.kind === 'apiKey' && text(credential.key))
			return { kind: 'apiKey', key: credential.key };
		if (credential.kind === 'oauth' && text(credential.accessToken))
			return { kind: 'oauth', accessToken: credential.accessToken };
		return null;
	}
	return text(row.key) ? { kind: 'apiKey', key: row.key } : null;
}

/** Check the saved credential and account; null when something is missing. */
function parseConnection(raw: unknown): StoredConnection | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (!text(row.athleteId) || !time(row.connectedAt)) return null;
	const credential = parseCredential(row);
	if (!credential) return null;
	return {
		athleteId: row.athleteId,
		athleteName: text(row.athleteName) ? row.athleteName : null,
		connectedAt: row.connectedAt,
		keyHint: text(row.keyHint) ? row.keyHint : credentialHint(credential),
		credential
	};
}

/** Check the list of sent activities, leaving out damaged rows. */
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
		/** Remembers an upload; a newer one of the same activity replaces it. */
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

/** Check the saved progress of the import; null when something is wrong. */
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
	return {
		athleteId: row.athleteId,
		from: row.from,
		next: row.next,
		seen: row.seen.filter(text),
		...(text(row.stuck) && { stuck: row.stuck }),
		...(typeof row.initial === 'boolean' && { initial: row.initial }),
		...(typeof row.rules === 'number' && { rules: row.rules }),
		...(Array.isArray(row.retake) && { retake: row.retake.filter(text) }),
		...(Array.isArray(row.retaken) && { retaken: row.retaken.filter(text) })
	};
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

/** A number that is zero or more, or null. */
const amount = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

/** Check the saved planned workouts, leaving out damaged rows. */
function parsePlanned(raw: unknown): PlannedCalendar | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (
		!text(row.athleteId) ||
		!time(row.fetchedAt) ||
		!text(row.oldest) ||
		!isDay(row.oldest) ||
		!text(row.newest) ||
		!isDay(row.newest) ||
		!Array.isArray(row.workouts)
	)
		return null;
	const workouts = row.workouts.flatMap((value: Record<string, unknown>): PlannedWorkout[] =>
		value && text(value.id) && text(value.day) && isDay(value.day) && text(value.name)
			? [
					{
						id: value.id,
						day: value.day,
						name: value.name,
						type: text(value.type) ? value.type : null,
						movingSeconds: amount(value.movingSeconds),
						load: amount(value.load),
						externalId: text(value.externalId) ? value.externalId : null,
						description: text(value.description) ? value.description : null
					}
				]
			: []
	);
	return {
		athleteId: row.athleteId,
		fetchedAt: row.fetchedAt,
		oldest: row.oldest,
		newest: row.newest,
		workouts
	};
}

/** The last fetched Intervals.icu calendar; a damaged copy reads as never fetched. */
export function localPlannedStore(
	storage: () => Storage | undefined = browserStorage
): PlannedStore {
	return {
		read: () => readJson(storage, PLANNED_KEY, parsePlanned),
		write: (calendar) => writeJson(storage, PLANNED_KEY, calendar)
	};
}

/** Check the saved result of the last sync; null when something is missing. */
function parseSyncStatus(raw: unknown): SyncStatus | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (!text(row.athleteId) || !time(row.lastRunAt)) return null;
	return {
		athleteId: row.athleteId,
		lastRunAt: row.lastRunAt,
		lastOkAt: time(row.lastOkAt) ? row.lastOkAt : null,
		lastError: text(row.lastError) ? row.lastError : null,
		refused: row.refused === true,
		...(time(row.deferredUntil) ? { deferredUntil: row.deferredUntil } : {})
	};
}

/** The last background sync beside the link; a damaged entry reads as never synced. */
export function localSyncStatus(
	storage: () => Storage | undefined = browserStorage
): SyncStatusStore {
	return {
		read: () => readJson(storage, SYNC_KEY, parseSyncStatus),
		write: (status) => writeJson(storage, SYNC_KEY, status)
	};
}

/** Check the saved OAuth daily budget; null when something is missing. */
function parseSyncBudget(raw: unknown): SyncBudget | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (!text(row.day) || !isDay(row.day)) return null;
	if (typeof row.remaining !== 'number' || !Number.isInteger(row.remaining) || row.remaining < 0)
		return null;
	return { day: row.day, remaining: row.remaining };
}

/** The OAuth daily request budget beside the link; a damaged entry starts the day fresh. */
export function localSyncBudget(
	storage: () => Storage | undefined = browserStorage
): SyncBudgetStore {
	return {
		read: () => readJson(storage, SYNC_BUDGET_KEY, parseSyncBudget),
		write: (budget) => writeJson(storage, SYNC_BUDGET_KEY, budget)
	};
}

/** Check the note that older weights are in. */
function parseWeightImport(raw: unknown): WeightImport | null {
	if (!raw || typeof raw !== 'object') return null;
	const { athleteId, connectedAt } = raw as Record<string, unknown>;
	return text(athleteId) && time(connectedAt) ? { athleteId, connectedAt } : null;
}

/** Check the saved threshold power; markers saved before the sync-efficiency change have no fetchedAt. */
function parseRemoteFtp(raw: unknown): RemoteFtp | null {
	if (!raw || typeof raw !== 'object') return null;
	const { athleteId, watts, fetchedAt } = raw as Record<string, unknown>;
	if (!text(athleteId) || !amount(watts)) return null;
	return {
		athleteId,
		watts: watts as number,
		...(typeof fetchedAt === 'number' && Number.isFinite(fetchedAt) ? { fetchedAt } : {})
	};
}

/** The FTP last seen on Intervals.icu; a damaged entry takes the current one over again. */
export function localRemoteFtp(
	storage: () => Storage | undefined = browserStorage
): RemoteFtpStore {
	return {
		read: () => readJson(storage, FTP_KEY, parseRemoteFtp),
		write: (seen) => writeJson(storage, FTP_KEY, seen)
	};
}

/** Check the saved plan push; null when something is missing. */
function parsePlanSyncState(raw: unknown): PlanSyncState | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (
		!text(row.athleteId) ||
		!text(row.planId) ||
		typeof row.revision !== 'number' ||
		!Number.isInteger(row.revision) ||
		row.revision < 1 ||
		!time(row.syncedAt)
	)
		return null;
	// The event-day range is optional: older markers lack it, and a damaged optional field is
	// dropped rather than voiding the whole marker — a voided marker would skip the reset cleanup.
	const oldestDay =
		typeof row.oldestDay === 'string' && isDay(row.oldestDay) ? row.oldestDay : undefined;
	const newestDay =
		typeof row.newestDay === 'string' && isDay(row.newestDay) ? row.newestDay : undefined;
	return {
		athleteId: row.athleteId,
		planId: row.planId,
		revision: row.revision,
		syncedAt: row.syncedAt,
		...(oldestDay ? { oldestDay } : {}),
		...(newestDay ? { newestDay } : {}),
		// Whatever is in it, its presence says that the push did not finish.
		...(Array.isArray(row.unfinished) ? { unfinished: row.unfinished.filter(text) } : {})
	};
}

/**
 * The last pushed or imported plan revision beside the link; a damaged entry pushes again, it
 * never blocks. Writing null clears the marker after a reset cleaned the calendar.
 */
export function localPlanSyncStore(
	storage: () => Storage | undefined = browserStorage
): PlanSyncStore {
	return {
		read: () => readJson(storage, PLAN_SYNC_KEY, parsePlanSyncState),
		write: (state) => writeJson(storage, PLAN_SYNC_KEY, state)
	};
}

/** Which connection brought in its older weights; a damaged entry fetches them again. */
export function localWeightImport(
	storage: () => Storage | undefined = browserStorage
): WeightImportStore {
	return {
		read: () => readJson(storage, WEIGHTS_KEY, parseWeightImport),
		write: (done) => writeJson(storage, WEIGHTS_KEY, done)
	};
}
