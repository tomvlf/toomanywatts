// SPDX-License-Identifier: Apache-2.0
/**
 * @file The only place in the app that talks to the website of Intervals.icu.
 */

import {
	KEY_REFUSED,
	SIGN_IN_REFUSED,
	OFFLINE,
	rateLimited as tooManyRequests,
	RIDE_RUNNING,
	TIMED_OUT,
	UNREACHABLE
} from '../../domain/sync';
import {
	applyServerRemaining,
	budgetAllows,
	budgetFor,
	spendRequest,
	SYNC_BUDGET_EXHAUSTED,
	type SyncBudget
} from '../../domain/sync-budget';
import { localDay, type BulkFitFile } from '../../domain/history';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { INTERVALS_API, type StoredConnection, type StoredCredential } from '../../domain/model';
import type {
	IntervalsGateway,
	ItemResult,
	RideInProgress,
	SyncBudgetStore
} from '../../domain/ports';
import {
	parseActivities,
	parseAthlete,
	parseLatestWeight,
	parseOldestActivityDay,
	parseWeights,
	parseWellness,
	parsePlannedWorkouts,
	parseRideFtp,
	parseUploadReceipt
} from '../acl/intervals-json';
import { inflate } from '../acl/fit-bytes';
import { matchFitFileNames, workerFitUnzip, type FitUnzip } from '../acl/fit-zip';

/** A reply slower than this counts as unreachable rather than leaving the page waiting. */
export const REQUEST_TIMEOUT_MS = 60_000;
/**
 * How long a request waits before retrying a transient network failure (owner decision D8):
 * a brief connection drop must not kill a long history import. After these waits the failure
 * is reported honestly, as before. Server answers (HTTP statuses) and timeouts are not
 * retried: a timeout already waited a full minute, and an answer is the server's own word.
 */
export const RETRY_WAITS_MS: readonly number[] = [3_000, 10_000, 30_000];
/**
 * How often a 429 answer carrying a Retry-After header is waited out before the failure is
 * reported (owner decision 2026-12-31, sync efficiency): the server asks for a pause, so a
 * long import rides out the rolling limit instead of stopping on it.
 */
export const RATE_LIMIT_RETRIES = 2;
/** A Retry-After wait is capped at this many milliseconds, so a run never sleeps for hours. */
export const RATE_LIMIT_MAX_WAIT_MS = 60_000;

/** Only what the import reads, so a window of activities stays a small reply. */
export const ACTIVITY_FIELDS = 'id,start_date_local,type,name,external_id,source,file_type';
/**
 * The row limit asked for on an activity list. The API documents no maximum; the import
 * halves a window whose reply reaches TRUNCATION_ROWS, so an undocumented server cap cannot
 * silently truncate a window (owner decision 2026-12-31, sync efficiency).
 */
export const ACTIVITY_LIMIT = 200;

/**
 * How far back the oldest-activity probe looks. One request covers any range, so this is
 * early enough for any realistic imported history; the API defaults `newest` to now.
 */
const OLDEST_PROBE_DAY = '1970-01-01';

/** Sends a request and waits for the answer. */
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** Waits between attempts; the real timer in the browser, a recorded fake in tests. */
type Sleep = (ms: number) => Promise<void>;
/** The network calls the gateway makes, replaceable in tests. */
export type HttpDeps = Readonly<{
	fetch: Fetch;
	online: () => boolean;
	sleep: Sleep;
	/** Unpacks a bulk FIT archive off the main thread; a codec worker in the browser. */
	unzip?: FitUnzip;
	/** The OAuth daily budget; present only when the gateway enforces it. */
	budget?: SyncBudgetContext;
	/** Tells whether a ride is going on; no request is sent then. */
	riding?: RideInProgress;
}>;

/** Where the OAuth daily request budget lives and how to read the current moment. */
export type SyncBudgetContext = Readonly<{
	store: SyncBudgetStore;
	now: () => number;
	/**
	 * True while this athlete's initial full history import is still catching up, so its
	 * activity list and file requests may surpass the daily budget (owner decision D7).
	 * Composition answers it from the saved import state.
	 */
	initialImport?: (athleteId: string) => boolean;
}>;

/** The real browser. Tests use a stand-in. */
const browser: HttpDeps = {
	fetch: (url, init) => globalThis.fetch(url, init),
	online: () => globalThis.navigator?.onLine !== false,
	sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
};

/** Basic auth for a pasted personal API key, Bearer for an OAuth access token. */
const authorization = (credential: StoredCredential): string =>
	credential.kind === 'apiKey'
		? `Basic ${btoa(`API_KEY:${credential.key}`)}`
		: `Bearer ${credential.accessToken}`;

/** Say what went wrong in the athlete's terms; the key never appears in a message. */
export function failure(
	response: Pick<Response, 'status' | 'headers'>,
	signIn: StoredCredential['kind'] = 'apiKey'
): string {
	if (response.status === 401 || response.status === 403)
		return signIn === 'apiKey' ? KEY_REFUSED : SIGN_IN_REFUSED;
	if (response.status === 429) {
		const wait = Number(response.headers.get('Retry-After'));
		return tooManyRequests(Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : null);
	}
	if (response.status === 404) return 'Intervals.icu does not know this athlete or activity.';
	return `Intervals.icu answered with an error (HTTP ${response.status}).`;
}

/** Whom a refused request concerns; nothing means every request for now. */
function scopeOf(status: number): { scope?: 'activity' | 'server' } {
	if (status >= 500) return { scope: 'server' };
	return [401, 403, 408, 429].includes(status) ? {} : { scope: 'activity' };
}

/** The init's headers as a plain record, so a call can add its own (e.g. Content-Type). */
function headerRecord(init: HeadersInit | undefined): Record<string, string> {
	if (!init) return {};
	if (init instanceof Headers) return Object.fromEntries(init.entries());
	if (Array.isArray(init)) return Object.fromEntries(init);
	return { ...init };
}

/**
 * Send one request to Intervals.icu. Only this origin is ever contacted; the credential
 * travels in the Authorization header, never in a URL; cookies, redirects and the HTTP
 * cache are off. `opts.exempt` keeps the request out of the daily budget entirely (the
 * initial history import, owner decision D7): it is neither counted nor refused by the
 * local budget, and still answers to the server's own limits.
 * A transient network failure — the browser offline, or no answer at all — is retried after
 * the RETRY_WAITS_MS backoff (owner decision D8), so a brief drop does not stop a run; when
 * the waits are spent the same honest error returns as without the retry. A 429 answer with
 * a Retry-After header is waited out as the server asks, at most RATE_LIMIT_RETRIES times,
 * each wait capped at RATE_LIMIT_MAX_WAIT_MS.
 */
export async function request(
	deps: HttpDeps,
	credential: StoredCredential,
	path: string,
	init: RequestInit = {},
	opts: { exempt?: boolean } = {}
): Promise<ItemResult<Response>> {
	// The base carries a path, so nothing appended to it can change the host.
	const url = `${INTERVALS_API}${path}`;
	// OAuth connections spend from the daily request budget (owner decision D6): the request
	// is counted when it is sent, and the response's X-RateLimit-Remaining header can only
	// lower the local count. API keys keep their own per-key limits and are not budgeted.
	// A storage failure fails open: sync keeps working and the next successful write resumes.
	const budget = credential.kind === 'oauth' && opts.exempt !== true ? deps.budget : undefined;
	let attempt = 0;
	let rateLimited = 0;
	for (;;) {
		// Here and nowhere else, so no caller can forget it: also a retry after a wait looks again.
		if (deps.riding?.()) return err(RIDE_RUNNING);
		if (!deps.online()) {
			const wait = RETRY_WAITS_MS[attempt];
			if (wait === undefined) return err(OFFLINE);
			attempt++;
			await deps.sleep(wait);
			continue;
		}
		let spent: SyncBudget | null = null;
		if (budget) {
			const stored = budget.store.read();
			const current = budgetFor(stored.ok ? stored.value : null, localDay(budget.now()));
			if (!budgetAllows(current)) return err(SYNC_BUDGET_EXHAUSTED);
			spent = spendRequest(current);
			budget.store.write(spent);
		}
		let response: Response;
		try {
			response = await deps.fetch(url, {
				...init,
				headers: {
					Accept: 'application/json',
					...headerRecord(init.headers),
					Authorization: authorization(credential)
				},
				credentials: 'omit',
				redirect: 'error',
				cache: 'no-store',
				referrerPolicy: 'no-referrer',
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
			});
		} catch (cause) {
			// A timeout already waited a full minute; it is not retried (owner decision D8).
			if (cause instanceof DOMException && cause.name === 'TimeoutError') return err(TIMED_OUT);
			const wait = RETRY_WAITS_MS[attempt];
			if (wait === undefined) return err(UNREACHABLE);
			attempt++;
			await deps.sleep(wait);
			continue;
		}
		if (budget && spent) {
			budget.store.write(
				applyServerRemaining(spent, response.headers.get('X-RateLimit-Remaining'))
			);
		}
		if (!response.ok) {
			// A 429 with a Retry-After header is the server asking for a pause, not a verdict:
			// wait as asked and try again, bounded, so a long import rides out the rolling
			// limit. When the waits are spent the same honest error returns as before.
			if (response.status === 429 && rateLimited < RATE_LIMIT_RETRIES) {
				const wait = Number(response.headers.get('Retry-After'));
				if (Number.isFinite(wait) && wait > 0) {
					rateLimited++;
					await deps.sleep(Math.min(wait * 1000, RATE_LIMIT_MAX_WAIT_MS));
					continue;
				}
			}
			return { ok: false, error: failure(response, credential.kind), ...scopeOf(response.status) };
		}
		return { ok: true, value: response };
	}
}

/** Read a JSON reply; a body that is not JSON is reported, not treated as empty. */
export async function json(response: Response): Promise<Result<unknown>> {
	try {
		return { ok: true, value: await response.json() };
	} catch {
		return err('Intervals.icu sent a reply this app cannot read.');
	}
}

/**
 * The Intervals.icu HTTP gateway. Every request goes to `https://intervals.icu` with the
 * athlete key, and none is made while offline or during a ride.
 */
export function intervalsGateway(
	deps: HttpDeps = browser,
	budget?: SyncBudgetContext,
	riding?: RideInProgress
): IntervalsGateway {
	const http: HttpDeps = { ...deps, ...(budget && { budget }), ...(riding && { riding }) };
	/** Unpacks bulk archives off the main thread; tests replace it with a fake. */
	const unzip: FitUnzip = http.unzip ?? workerFitUnzip();
	/** True when this connection's initial history import may surpass the daily budget (D7). */
	const initialImportExempt = (connection: StoredConnection): boolean =>
		http.budget?.initialImport?.(connection.athleteId) === true;
	/** GET one JSON resource under the connected athlete and parse it. */
	async function readJson<T>(
		connection: StoredConnection,
		path: string,
		parse: (body: unknown) => Result<T>
	): Promise<Result<T>> {
		const athlete = `/athlete/${encodeURIComponent(connection.athleteId)}`;
		const response = await request(http, connection.credential, `${athlete}${path}`);
		if (!response.ok) return response;
		const body = await json(response.value);
		return body.ok ? parse(body.value) : body;
	}
	return {
		/** Asks which account belongs to the credential. */
		async athlete(credential) {
			const response = await request(http, credential, '/athlete/0');
			if (!response.ok) return response;
			const body = await json(response.value);
			return body.ok ? parseAthlete(body.value) : body;
		},
		/** Revokes an OAuth token server-side; API-key connections need no request. */
		async revoke(connection) {
			if (connection.credential.kind !== 'oauth') return ok(undefined);
			const response = await request(http, connection.credential, '/disconnect-app', {
				method: 'DELETE'
			});
			if (!response.ok) return err(response.error);
			return ok(undefined);
		},
		/** Uploads one activity file. */
		async upload(connection, file) {
			const form = new FormData();
			form.append(
				'file',
				new Blob([file.bytes], { type: 'application/octet-stream' }),
				file.filename
			);
			const query = new URLSearchParams({
				name: file.name,
				external_id: file.externalId,
				device_name: 'Too Many Watts'
			});
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/activities?${query}`,
				{ method: 'POST', body: form }
			);
			if (!response.ok) return response;
			const body = await json(response.value);
			return body.ok ? parseUploadReceipt(response.value.status, body.value) : body;
		},
		/** Asks for the activities in a period. */
		async activities(connection, oldest, newest) {
			const query = new URLSearchParams({
				oldest,
				newest: `${newest}T23:59:59`,
				fields: ACTIVITY_FIELDS,
				limit: String(ACTIVITY_LIMIT)
			});
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/activities?${query}`,
				{},
				{ exempt: initialImportExempt(connection) }
			);
			if (!response.ok) return response;
			const body = await json(response.value);
			return body.ok ? parseActivities(body.value) : body;
		},
		/**
		 * Asks for every activity's start day in one wide request (newest defaults to now per
		 * the API), so a full history import can start at the athlete's true first day. The
		 * probe sets up the initial import, so it may surpass the daily budget too (D7).
		 */
		async oldestActivityDay(connection) {
			const query = new URLSearchParams({
				oldest: OLDEST_PROBE_DAY,
				fields: 'start_date_local'
			});
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/activities?${query}`,
				{},
				{ exempt: true }
			);
			if (!response.ok) return response;
			const body = await json(response.value);
			return body.ok ? parseOldestActivityDay(body.value) : body;
		},
		/** Asks for the planned workouts in a period, in one event category. */
		async plannedWorkouts(connection, oldest, newest, category = 'WORKOUT') {
			const query = new URLSearchParams({
				oldest,
				newest,
				category,
				fields:
					'id,start_date_local,name,type,moving_time,icu_training_load,external_id,description'
			});
			return readJson(connection, `/events?${query}`, parsePlannedWorkouts);
		},
		/**
		 * Creates or updates the events in one bulk upsert by external ID. Null fields are
		 * omitted, never zero-filled; a workout file rides along when one was encoded. The HTTP
		 * status is the answer — the reply body is not parsed (plan step 3.3 verifies the API's
		 * reply shape against the real service).
		 */
		async upsertEvents(connection, events) {
			if (events.length === 0) return ok(undefined);
			const body = events.map((event) => ({
				category: event.category ?? 'WORKOUT',
				external_id: event.externalId,
				start_date_local: `${event.day}T00:00:00`,
				name: event.name,
				...(event.type !== null && { type: event.type }),
				...(event.movingSeconds !== null && { moving_time: event.movingSeconds }),
				...(event.distanceM != null && { distance: event.distanceM }),
				...(event.load !== null && { icu_training_load: event.load }),
				description: event.description,
				...(event.filename !== undefined && {
					filename: event.filename,
					file_contents: event.fileContents
				})
			}));
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/events/bulk?upsert=true`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				}
			);
			if (!response.ok) return response;
			return ok(undefined);
		},
		/**
		 * Deletes events in one bulk request; only TMW-marked events are ever passed here.
		 * The body carries numeric ids only: an external_id would have to come from the
		 * calling OAuth application, which an API-key connection does not have.
		 */
		async deleteEvents(connection, eventIds) {
			const ids = eventIds.map(Number);
			if (ids.some((id) => !Number.isFinite(id)))
				return err('A calendar event id was not a number; nothing was deleted.');
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/events/bulk-delete`,
				{
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(ids.map((id) => ({ id })))
				}
			);
			if (!response.ok) return response;
			return ok(undefined);
		},
		rideFtp: (connection) => readJson(connection, '/sport-settings', parseRideFtp),
		/** Asks for the newest weight in a period. */
		latestWeight(connection, oldest, newest) {
			const query = new URLSearchParams({ oldest, newest, fields: 'id,weight' });
			return readJson(connection, `/wellness?${query}`, parseLatestWeight);
		},
		/** Asks for all weights in a period. */
		weights(connection, oldest, newest) {
			const query = new URLSearchParams({ oldest, newest, fields: 'id,weight' });
			return readJson(connection, `/wellness?${query}`, parseWeights);
		},
		/** Asks for the morning measurements in a period. */
		wellness(connection, oldest, newest) {
			const query = new URLSearchParams({
				oldest,
				newest,
				fields: 'id,restingHR,hrv,sleepSecs,sleepScore'
			});
			return readJson(connection, `/wellness?${query}`, parseWellness);
		},
		/** Downloads the original file of one activity. */
		async fitFile(connection, activityId) {
			const response = await request(
				http,
				connection.credential,
				`/activity/${encodeURIComponent(activityId)}/fit-file`,
				{},
				{ exempt: initialImportExempt(connection) }
			);
			if (!response.ok) return response;
			let bytes;
			try {
				bytes = new Uint8Array(await response.value.arrayBuffer());
			} catch {
				return err('The activity file download broke off. Try again.');
			}
			const file = await inflate(bytes);
			return file.ok ? file : { ...file, scope: 'activity' };
		},
		/**
		 * Downloads the generated FIT files of several activities as one ZIP archive and
		 * unpacks it off the main thread. The API documents neither a size limit nor the
		 * entry naming, so entries that match no requested id are left out and any failure
		 * answers with an error: the caller then fetches the files one at a time, and the
		 * import never depends on this optimization (owner decision 2026-12-31). The ids
		 * go comma-separated, the way this API takes every array parameter (the activity
		 * list's `fields` works the same way).
		 */
		async fitFiles(connection, activityIds) {
			if (!activityIds.length) return ok([]);
			const query = new URLSearchParams({ ids: activityIds.join(',') });
			const response = await request(
				http,
				connection.credential,
				`/athlete/${encodeURIComponent(connection.athleteId)}/download-fit-files?${query}`,
				{ method: 'POST' },
				{ exempt: initialImportExempt(connection) }
			);
			if (!response.ok) return response;
			let bytes;
			try {
				bytes = new Uint8Array(await response.value.arrayBuffer());
			} catch {
				return err('The activity file download broke off. Try again.');
			}
			const inflated = await unzip(bytes);
			if (!inflated.ok) return { ...inflated, scope: 'server' };
			const matched = matchFitFileNames(
				inflated.value.map((entry) => entry.name),
				activityIds
			);
			const files: BulkFitFile[] = [];
			for (const entry of inflated.value) {
				const id = matched.get(entry.name);
				if (id) files.push({ id, bytes: entry.bytes });
			}
			return ok(files);
		}
	};
}
