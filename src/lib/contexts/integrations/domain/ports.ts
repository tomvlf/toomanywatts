// SPDX-License-Identifier: Apache-2.0
/**
 * @file What this part needs from the outside: the website itself, and places on this device to remember
 * things. Tests use the simple stand-ins at the end.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { SportId } from '$lib/shared-kernel/sports';
import { credentialSecret } from './model';
import type {
	IntervalsAthlete,
	OAuthClientConfig,
	OAuthPkcePair,
	OAuthTokenResponse,
	PendingOAuth,
	StoredConnection,
	StoredCredential,
	UploadRecord
} from './model';
import type { FitActivity, UploadSource } from './upload';
import type { BulkFitFile, Day, ImportState, LocalActivity, RemoteActivity } from './history';
import type { PlannedCalendar, PlannedWorkout } from './planned';
import type { ImportedPlanDraft, PlanEventCategory, PlanSyncDto, PlannedEventDraft } from './plan-sync';
import type { WorkoutExportDto } from './workout-file';
import type { DatedThreshold } from './thresholds';
import type { SyncStatus } from './sync';
import type { SyncBudget } from './sync-budget';
import type { Weighing, WeightImport } from './weights';
import type { RemoteWellness } from './wellness';

/** The current time, injected so tests can fix it. */
export type Clock = ClockPort;

/** One file for Intervals.icu, with the name and external ID it should carry. */
export type UploadFile = Readonly<{
	/** The name of the file. */
	filename: string;
	/** The file itself. */
	bytes: Uint8Array<ArrayBuffer>;
	/** The title it gets there. */
	name: string;
	/** The name by which the website recognises the same activity. */
	externalId: string;
}>;

/**
 * A result about one activity. A failure without `scope` holds for every request (offline, a
 * refused key, a rate limit); `activity` concerns this activity alone, and after `server` the
 * next request may work or not.
 */
export type ItemResult<T> =
	/** It worked. */
	| Readonly<{ ok: true; value: T }>
	/** It did not, with the reason and what it applies to. */
	| Readonly<{ ok: false; error: string; scope?: 'activity' | 'server' }>;

/** Intervals.icu's answer to an upload: `created` is false when it already had the file. */
export type UploadReceipt = Readonly<{ remoteId: string | null; created: boolean }>;

/**
 * The only adapter that reaches Intervals.icu. Every call is one the athlete asked for; each
 * failure (offline, refused key, rate limit, unreadable reply) comes back as its own message.
 */
export interface IntervalsGateway {
	/** The athlete the credential belongs to; also proves the credential works. */
	athlete(credential: StoredCredential): Promise<Result<IntervalsAthlete>>;
	/**
	 * Revoke an OAuth token server-side (DELETE /api/v1/disconnect-app). API-key
	 * connections have nothing to revoke and answer ok without a request.
	 */
	revoke(connection: StoredConnection): Promise<Result<void>>;
	/** Send one activity. */
	upload(connection: StoredConnection, file: UploadFile): Promise<ItemResult<UploadReceipt>>;
	/** Activities that started between two local days, both inclusive. */
	activities(
		connection: StoredConnection,
		oldest: Day,
		newest: Day
	): Promise<Result<readonly RemoteActivity[]>>;
	/**
	 * The local day of the athlete's oldest activity, or null when there are none. One wide
	 * list request with minimal fields, so a full history import starts at the true beginning
	 * instead of spending the daily request budget on empty windows.
	 */
	oldestActivityDay(connection: StoredConnection): Promise<Result<Day | null>>;
	/** One activity as a FIT file Intervals.icu generates from its data. */
	fitFile(
		connection: StoredConnection,
		activityId: string
	): Promise<ItemResult<Uint8Array<ArrayBuffer>>>;
	/**
	 * The generated FIT files of several activities in one bulk request, keyed by activity
	 * id. Activities the archive does not carry are absent from the answer; an error answer
	 * means the caller should fetch the files one at a time instead.
	 */
	fitFiles(
		connection: StoredConnection,
		activityIds: readonly string[]
	): Promise<ItemResult<readonly BulkFitFile[]>>;
	/** Workouts planned on the Intervals.icu calendar between two local days, inclusive. */
	plannedWorkouts(
		connection: StoredConnection,
		oldest: Day,
		newest: Day,
		/** The event category to read; WORKOUT for the calendar copy, NOTE for plan manifests. */
		category?: PlanEventCategory
	): Promise<Result<readonly PlannedWorkout[]>>;
	/**
	 * Create or update calendar events in one bulk request, upserting by each event's external
	 * ID. Only events carrying TMW's plan prefix are ever sent. The HTTP status is the answer;
	 * the reply body is not needed (step 3.3 of the plan verifies the API's reply shape).
	 */
	upsertEvents(
		connection: StoredConnection,
		events: readonly PlannedEventDraft[]
	): Promise<ItemResult<void>>;
	/**
	 * Delete calendar events by their Intervals.icu IDs, in one bulk request. Only events
	 * carrying TMW's plan prefix are ever deleted; athlete-created events are untouchable.
	 */
	deleteEvents(
		connection: StoredConnection,
		eventIds: readonly string[]
	): Promise<ItemResult<void>>;
	/** Cycling FTP from the athlete's Ride sport settings; null when none is set. */
	rideFtp(connection: StoredConnection): Promise<Result<number | null>>;
	/** The newest weighed day between two local days; null when none has a weight. */
	latestWeight(
		connection: StoredConnection,
		oldest: Day,
		newest: Day
	): Promise<Result<Readonly<{ day: Day; kg: number }> | null>>;
	/** Every weighing between two local days, inclusive, in any order. */
	weights(
		connection: StoredConnection,
		oldest: Day,
		newest: Day
	): Promise<Result<readonly Weighing[]>>;
	/** Overnight values (resting HR, HRV, sleep) per day between two local days, inclusive. */
	wellness(
		connection: StoredConnection,
		oldest: Day,
		newest: Day
	): Promise<Result<readonly RemoteWellness[]>>;
}

/**
 * Where imported overnight values go: Analysis's morning readings, through its own query
 * and command so its range checks and events apply.
 */
export interface MorningReadings {
	/** The newest local day already stored; null before the first import. */
	newestDay(): Promise<Result<Day | null>>;
	/** Store the days; returns the days that changed. */
	record(days: readonly RemoteWellness[]): Promise<Result<readonly Day[]>>;
}

/** Keep morning readings in memory for tests. */
export function memoryMorningReadings(newest: Day | null = null) {
	const recorded: RemoteWellness[] = [];
	const readings: MorningReadings = {
		newestDay: async () =>
			ok(
				recorded
					.map((r) => r.day)
					.sort()
					.at(-1) ?? newest
			),
		/** Notes the days it was given. */
		async record(days) {
			recorded.push(...days);
			return ok(days.map((d) => d.day));
		}
	};
	return { readings, recorded };
}

/** Analysis's dated body weights, filled through its own command; its range checks apply. */
export interface PastWeights {
	/** Add weights to days that have none; returns how many days got one. */
	record(weights: readonly Readonly<{ day: Day; weightKg: number }>[]): Promise<Result<number>>;
}

/** Which connection already brought in its older weights, beside the link in localStorage. */
export interface WeightImportStore {
	/** The last import of weights; null when there was none. */
	read(): Result<WeightImport | null>;
	/** Remember an import; null forgets it. */
	write(done: WeightImport | null): Result<void>;
}

/** The cycling FTP last seen on Intervals.icu, beside the link in localStorage. */
export type RemoteFtp = Readonly<{
	athleteId: string;
	watts: number;
	/** When it was seen; absent in markers saved before the sync-efficiency change. */
	fetchedAt?: number;
}>;
/** Remembers the last threshold power seen on the website. */
export interface RemoteFtpStore {
	/** The last one seen. */
	read(): Result<RemoteFtp | null>;
	/** Remember a new one; null forgets it. */
	write(seen: RemoteFtp | null): Result<void>;
}

/** In-memory last seen FTP for tests. */
export function memoryRemoteFtp(initial: RemoteFtp | null = null): RemoteFtpStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers which activities were seen. */
		write(seen) {
			stored = seen;
			return ok(undefined);
		}
	};
}

/** In-memory marker of the older-weights import for tests. */
export function memoryWeightImport(initial: WeightImport | null = null): WeightImportStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers what is done. */
		write(done) {
			stored = done;
			return ok(undefined);
		}
	};
}

/** Keep added weights in memory for tests. */
export function memoryPastWeights() {
	const recorded: Readonly<{ day: Day; weightKg: number }>[] = [];
	const weights: PastWeights = {
		/** Notes the rows it was given. */
		async record(rows) {
			recorded.push(...rows);
			return ok(rows.length);
		}
	};
	return { weights, recorded };
}

/** The last fetched Intervals.icu calendar stretch, in localStorage beside the link. */
export interface PlannedStore {
	/** The copy on this device; null when there is none. */
	read(): Result<PlannedCalendar | null>;
	/** Replace the copy. */
	write(calendar: PlannedCalendar): Result<void>;
}

/** Analysis's dated cycling thresholds, reached through its public queries and command. */
export interface RideThresholds {
	/** Every dated ride entry, in any order. */
	history(): Promise<Result<readonly DatedThreshold[]>>;
	/** Body weight in effect on a day, from entries of any sport; null if never entered. */
	weightOn(day: Day): Promise<Result<number | null>>;
	/** Save one dated ride entry, replacing an entry of the same day. */
	record(entry: DatedThreshold): Promise<Result<void>>;
}

/** Import progress beside the link, in localStorage; one state per athlete. */
export interface ImportStateStore {
	/** How far the import got. */
	read(): Result<ImportState | null>;
	/** Remember how far it got. */
	write(state: ImportState): Result<void>;
}

/** The activities on this device, so an import fetches only what is missing. */
export interface LocalActivities {
	/** Every stored activity, without its measurements. */
	list(): Promise<Result<readonly LocalActivity[]>>;
}

/** Fixed local activities for tests. */
export const memoryLocalActivities = (rows: readonly LocalActivity[] = []): LocalActivities => ({
	list: async () => ok(rows)
});

/** What storing one downloaded file did, in the local importer's own counts. */
export type FileImport = Readonly<{
	/** How many were stored. */
	imported: number;
	/** How many were here already. */
	duplicates: number;
	/** How many were left out because the app cannot use them. */
	skipped: number;
	/** How many failed. */
	failed: number;
	/** How many of the failed ones were readable but could not be stored; none when absent. */
	unsaved?: number;
	/** The reasons, one line each. */
	reasons: readonly string[];
}>;

/**
 * The local activity import (Outdoor's), fed one file at a time. The files of one history
 * import form one run: the local import announces it once, so background analysis and the
 * FTP estimate wait for the whole run instead of restarting after every file.
 */
export interface ActivityImporter {
	/** The source's activity name and kind win over what the file itself says. */
	importFile(
		name: string,
		bytes: Uint8Array<ArrayBuffer>,
		details?: Readonly<{ title?: string; kind?: ActivityKind }>
	): Promise<Result<FileImport>>;
	/** End the run the imported files belong to; nothing happens without one. */
	finish(): Promise<void>;
}

/** The link and its credential in this browser only: never in IndexedDB or backups. */
export interface ConnectionStore {
	/** The saved credential and account; null when there is none. */
	read(): Result<StoredConnection | null>;
	/** Save a credential and account. */
	write(connection: StoredConnection): Result<void>;
	/** Forget them. */
	clear(): Result<void>;
}

/**
 * Exchanges an OAuth authorization code for a token. Production: the optional
 * same-origin route (OAUTH_EXCHANGE_PATH) that forwards to Intervals.icu server-to-server;
 * the browser never calls the Intervals.icu token endpoint directly.
 */
export interface OAuthExchange {
	/** Swap the code for a token through the same-origin route. */
	exchange(input: {
		code: string;
		verifier: string;
		/** Byte-identical to the redirect_uri of the authorize request. */
		redirectUri: string;
		clientId: string;
	}): Promise<Result<OAuthTokenResponse>>;
}

/** A connect attempt in progress; sessionStorage-backed so it dies with the tab. */
export interface PendingOAuthStore {
	/** The attempt in progress; null when there is none. */
	read(): Result<PendingOAuth | null>;
	/** Remember an attempt. */
	write(pending: PendingOAuth): Result<void>;
	/** Forget the attempt. */
	clear(): Result<void>;
}

/** Generates the PKCE pair and CSRF state for one connect attempt (crypto-backed). */
export interface OAuthPkce {
	/** A fresh state, verifier and S256 challenge; async because Web Crypto is. */
	generate(): Promise<OAuthPkcePair>;
}

/** Reads the public OAuth client configuration from the optional same-origin route. */
export interface OAuthConfigSource {
	/** The configuration; null when this deployment has no OAuth route configured. */
	read(): Promise<Result<OAuthClientConfig | null>>;
}

/** Which local activities this browser uploaded, kept beside the connection. */
export interface UploadLedger {
	/** Everything sent so far. */
	list(): Result<readonly UploadRecord[]>;
	/** Remember one that was sent. */
	record(upload: UploadRecord): Result<void>;
}

/** One local activity's samples and positions; null when no such activity is stored. */
export interface UploadSourceReader {
	/** Read one activity. */
	get(activityId: ID): Promise<Result<UploadSource | null>>;
}

/** Encode off the main thread: a long ride is too much work for one ride-time task. */
export interface FitEncoder {
	/** The sports the FIT file can carry; an upload of any other one is refused up front. */
	readonly sports: readonly SportId[];
	/** Turn an activity into the bytes of a FIT file. */
	encode(activity: FitActivity): Promise<Result<Uint8Array<ArrayBuffer>>>;
}

/** The last background sync beside the link in localStorage; outside backups. */
export interface SyncStatusStore {
	/** How the last sync went; null when there was none. */
	read(): Result<SyncStatus | null>;
	/** Remember how it went. */
	write(status: SyncStatus): Result<void>;
}

/**
 * Activities recorded in this app (the cockpit saved them), not imported, not simulated,
 * started at or after `since`, oldest first. Imports never go back to Intervals.icu.
 */
export interface UploadCandidates {
	/** The activities recorded since a moment. */
	list(since: number): Promise<Result<readonly ID[]>>;
}

/** Fixed upload candidates for tests: each ID with its start time. */
export function memoryUploadCandidates(
	rows: readonly Readonly<{ id: ID; at: number }>[] = []
): UploadCandidates {
	return {
		list: async (since) =>
			ok(
				[...rows]
					.filter((row) => row.at >= since)
					.sort((a, b) => a.at - b.at)
					.map((row) => row.id)
			)
	};
}

/** In-memory sync status for tests. */
export function memorySyncStatus(initial: SyncStatus | null = null): SyncStatusStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the outcome of the last sync. */
		write(status) {
			stored = status;
			return ok(undefined);
		}
	};
}

/** The OAuth daily request budget beside the link in localStorage; outside backups (D6). */
export interface SyncBudgetStore {
	/** The stored budget; null when there was none. */
	read(): Result<SyncBudget | null>;
	/** Remember the budget. */
	write(budget: SyncBudget): Result<void>;
}

/** In-memory sync budget for tests. */
export function memorySyncBudget(initial: SyncBudget | null = null): SyncBudgetStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the budget. */
		write(budget) {
			stored = budget;
			return ok(undefined);
		}
	};
}

/** True while a ride runs: integrations sends nothing then. */
export type RideInProgress = () => boolean;

/**
 * The newest coach plan for a push, read through Coaching's own query (its ACL adapter maps the
 * DTO). Null when no plan exists; a read failure stays an error.
 */
export interface PlanSource {
	/** The newest plan, or null when none exists. */
	latest(): Promise<Result<PlanSyncDto | null>>;
}

/** In-memory plan source for tests; `set` simulates a coach write between calls. */
export function memoryPlanSource(
	initial: PlanSyncDto | null = null
): PlanSource & {
	/** Replaces the plan; tests use it to simulate a coach write. */
	set(plan: PlanSyncDto | null): void;
} {
	let stored = initial;
	return {
		/** The stored plan. */
		latest: async () => ok(stored),
		/** Replaces the stored plan. */
		set(plan) {
			stored = plan;
		}
	};
}

/**
 * Workout structures for the files attached to pushed events, read through Workouts' own query
 * (its ACL adapter maps the DTO). Workouts that cannot be resolved are absent from the result;
 * the caller detects them by ID and skips those sessions with a reason.
 */
export interface WorkoutExportSource {
	/** The resolved workouts in the requested order; unresolved IDs are absent. */
	get(ids: readonly ID[]): Promise<Result<readonly WorkoutExportDto[]>>;
}

/** In-memory workout export source for tests; answers the requested IDs from `initial`. */
export function memoryWorkoutExportSource(
	initial: readonly WorkoutExportDto[] = []
): WorkoutExportSource {
	return {
		/** The requested workouts that `initial` holds. */
		get: async (ids) => ok(initial.filter((workout) => ids.includes(workout.id)))
	};
}

/**
 * The coaching command that saves an imported plan. The write stays in Coaching (its own
 * repository, audit and event); integrations only carries the draft across its ACL adapter.
 */
export interface PlanImporter {
	/**
	 * Saves the draft through Coaching's command. Answers the plan ID and the local revision it
	 * was saved with, so the caller can mark that revision as already on the remote calendar.
	 */
	import(draft: ImportedPlanDraft): Promise<Result<{ planId: ID; revision: number }>>;
}

/** In-memory plan importer for tests; records every draft it was given. */
export function memoryPlanImporter(initial?: { planId: ID; revision?: number }) {
	const drafts: ImportedPlanDraft[] = [];
	const importer: PlanImporter = {
		/** Records the draft and answers the scripted plan ID and revision (1 by default). */
		async import(draft) {
			drafts.push(draft);
			return ok({ planId: initial?.planId ?? draft.planId, revision: initial?.revision ?? 1 });
		}
	};
	return { importer, drafts };
}

/**
 * What one plan push or import wrote beside the link, in localStorage; one state per athlete. An
 * import writes it too, marking the remote calendar as already carrying that revision, so a fresh
 * instance never re-pushes (and never wipes) the plan it just imported.
 */
export type PlanSyncState = Readonly<{
	/** The account the plan was pushed to. */
	athleteId: string;
	/** The plan that was pushed. */
	planId: ID;
	/** Its revision at push time; a newer revision is pushed again. */
	revision: number;
	/** When the push finished, in Unix milliseconds. */
	syncedAt: number;
	/**
	 * The earliest calendar day an event was written with; delete listings reach back to it, so
	 * ageing events never fall out of the window. Absent on markers saved by older versions.
	 */
	oldestDay?: Day;
	/**
	 * The latest calendar day an event was written with; delete listings reach forward to it.
	 * Absent on markers saved by older versions.
	 */
	newestDay?: Day;
}>;

/** The last pushed plan revision per athlete, beside the link in localStorage. */
export interface PlanSyncStore {
	/** The last push or import marker; null when there was none. */
	read(): Result<PlanSyncState | null>;
	/** Remember a push or import; null clears the marker after a reset cleanup. */
	write(state: PlanSyncState | null): Result<void>;
}

/** In-memory plan sync store for tests. */
export function memoryPlanSyncStore(initial: PlanSyncState | null = null): PlanSyncStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the push, or clears the marker when null. */
		write(state) {
			stored = state;
			return ok(undefined);
		}
	};
}

/** In-memory planned-workout store for tests. */
export function memoryPlannedStore(initial: PlannedCalendar | null = null): PlannedStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the calendar. */
		write(calendar) {
			stored = calendar;
			return ok(undefined);
		}
	};
}

/** Keep ride entries by day, as Analysis keeps one entry per sport and day. */
export function memoryRideThresholds(
	initial: readonly DatedThreshold[] = [],
	weight: number | null = null
) {
	const entries = new Map(initial.map((entry) => [entry.day, entry]));
	const thresholds: RideThresholds = {
		history: async () => ok([...entries.values()]),
		weightOn: async () => ok(weight),
		/** Stores the thresholds of one day. */
		async record(entry) {
			entries.set(entry.day, entry);
			return ok(undefined);
		}
	};
	return { thresholds, entries };
}

/** In-memory import progress store for tests. */
export function memoryImportState(initial: ImportState | null = null): ImportStateStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers how far the import is. */
		write(state) {
			stored = state;
			return ok(undefined);
		}
	};
}

/** Count every file as one imported activity, or as a duplicate when its name was seen. */
export function memoryActivityImporter() {
	const names: string[] = [];
	/** Each finish() that ended a run, with the files that run imported. */
	const runs: string[][] = [];
	let run: string[] | null = null;
	const importer: ActivityImporter = {
		/** Ends the group of files. */
		async finish() {
			if (run) runs.push(run);
			run = null;
		},
		/** Pretends to import a file; the same name twice counts as a duplicate. */
		async importFile(name) {
			const duplicate = names.includes(name);
			names.push(name);
			(run ??= []).push(name);
			return ok({
				imported: duplicate ? 0 : 1,
				duplicates: duplicate ? 1 : 0,
				skipped: 0,
				failed: 0,
				reasons: duplicate ? ['Already stored.'] : []
			});
		}
	};
	return { importer, names, runs };
}

/** In-memory connection store for tests. */
export function memoryConnectionStore(initial: StoredConnection | null = null): ConnectionStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the credential. */
		write(connection) {
			stored = connection;
			return ok(undefined);
		},
		/** Forgets the credential. */
		clear() {
			stored = null;
			return ok(undefined);
		}
	};
}

/** Scriptable in-memory OAuth exchange for tests; records every call. */
export function memoryOAuthExchange(answer: Result<OAuthTokenResponse> = ok({ accessToken: 'test-token-never-real' })) {
	const calls: { code: string; verifier: string; redirectUri: string; clientId: string }[] = [];
	const exchange: OAuthExchange = {
		/** Answers with the scripted result and records the call. */
		async exchange(input) {
			calls.push(input);
			return answer;
		}
	};
	return { exchange, calls };
}

/** In-memory pending-OAuth store for tests. */
export function memoryPendingOAuthStore(initial: PendingOAuth | null = null): PendingOAuthStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the attempt. */
		write(pending) {
			stored = pending;
			return ok(undefined);
		},
		/** Forgets the attempt. */
		clear() {
			stored = null;
			return ok(undefined);
		}
	};
}

/** Fixed PKCE pair for tests; production generates real random values. */
export const fixedOAuthPkce = (pair: OAuthPkcePair): OAuthPkce => ({
	/** Always the same pair. */
	generate: () => Promise.resolve(pair)
});

/** Fixed OAuth client configuration for tests. */
export const memoryOAuthConfigSource = (
	config: OAuthClientConfig | null = { clientId: '42' }
): OAuthConfigSource => ({
	/** Always the same answer. */
	read: () => Promise.resolve(ok(config))
});

/** Keep one record per activity and athlete, the newest upload winning, as the local adapter does. */
export function memoryUploadLedger(initial: readonly UploadRecord[] = []): UploadLedger {
	let rows = [...initial];
	return {
		list: () => ok(rows),
		/** Remembers an upload; a newer one of the same activity replaces it. */
		record(upload) {
			rows = [
				...rows.filter(
					(row) => row.activityId !== upload.activityId || row.athleteId !== upload.athleteId
				),
				upload
			];
			return ok(undefined);
		}
	};
}

/** In-memory upload sources for tests. */
export const memoryUploadSources = (sources: readonly UploadSource[]): UploadSourceReader => ({
	get: async (id) => ok(sources.find((source) => source.id === id) ?? null)
});

/** Encode to the sample count as one byte per sample, enough to check what was sent. */
export const fakeFitEncoder: FitEncoder = {
	sports: ['ride', 'run'],
	encode: async (activity) =>
		activity.samples.length
			? ok(new Uint8Array(activity.samples.length))
			: err('FIT export needs a known sport, a start time and 1 to 200000 samples.')
};

/** Answer with fixed results and record every call, without any network. */
export function scriptedIntervalsGateway(
	answers: {
		/** The answer about the account. */
		athlete?: Result<IntervalsAthlete>;
		/** The answer to a revoke call. */
		revoke?: Result<void>;
		/** The answer to an upload. */
		upload?: Result<UploadReceipt>;
		/** Listed activities; a window gets those whose local start day falls inside it. */
		activities?: Result<readonly RemoteActivity[]>;
		/** FIT bytes per activity ID; a missing one answers with an error. */
		files?: Readonly<Record<string, ItemResult<Uint8Array<ArrayBuffer>>>>;
		/** The answer to a bulk FIT download; default refuses, so tests use single files. */
		fitFiles?: ItemResult<readonly BulkFitFile[]>;
		/** The answer about planned workouts. */
		planned?: Result<readonly PlannedWorkout[]>;
		/** The answer about planned workouts in the NOTE category (plan manifests). */
		plannedNotes?: Result<readonly PlannedWorkout[]>;
		/** The answer to a bulk event upsert. */
		upsert?: ItemResult<void>;
		/** The answer to a bulk event deletion. */
		remove?: ItemResult<void>;
		/** The answer about threshold power. */
		ftp?: Result<number | null>;
		/** The answer about the newest weight. */
		weight?: Result<Readonly<{ day: Day; kg: number }> | null>;
		/** Weighings; a request gets those between its days. */
		weights?: Result<readonly Weighing[]>;
		/** The answer about sleep and heart rate. */
		wellness?: Result<readonly RemoteWellness[]>;
	} = {}
) {
	const calls: {
		athlete: string[];
		revoke: string[];
		upload: { athleteId: string; file: UploadFile }[];
		activities: [Day, Day][];
		oldestActivityDay: string[];
		fitFile: string[];
		fitFiles: string[][];
		planned: [Day, Day][];
		upsert: { athleteId: string; events: readonly PlannedEventDraft[] }[];
		remove: { athleteId: string; eventIds: string[] }[];
		ftp: string[];
		weight: [Day, Day][];
		weights: [Day, Day][];
		wellness: [Day, Day][];
	} = {
		athlete: [],
		revoke: [],
		upload: [],
		activities: [],
		oldestActivityDay: [],
		fitFile: [],
		fitFiles: [],
		planned: [],
		upsert: [],
		remove: [],
		ftp: [],
		weight: [],
		weights: [],
		wellness: []
	};
	const gateway: IntervalsGateway = {
		/** The account that belongs to the credential. */
		async athlete(credential) {
			calls.athlete.push(credentialSecret(credential));
			return answers.athlete ?? ok({ id: 'i1', name: 'Athlete' });
		},
		/** Pretends to revoke an OAuth token; API keys need no request. */
		async revoke(connection) {
			if (connection.credential.kind !== 'oauth') return ok(undefined);
			calls.revoke.push(connection.athleteId);
			return answers.revoke ?? ok(undefined);
		},
		/** Pretends to upload a file. */
		async upload(connection, file) {
			calls.upload.push({ athleteId: connection.athleteId, file });
			return answers.upload ?? ok({ remoteId: 'r1', created: true });
		},
		/** The activities in a period. */
		async activities(_connection, oldest, newest) {
			calls.activities.push([oldest, newest]);
			const listed = answers.activities ?? ok([]);
			if (!listed.ok) return listed;
			return ok(
				listed.value.filter((row) => {
					const day = row.startLocal.slice(0, 10);
					return day >= oldest && day <= newest;
				})
			);
		},
		/** The oldest activity's day, from the same scripted list; a failed list fails the probe. */
		async oldestActivityDay(connection) {
			calls.oldestActivityDay.push(connection.athleteId);
			const listed = answers.activities ?? ok([]);
			if (!listed.ok) return listed;
			const days = listed.value.map((row) => row.startLocal.slice(0, 10)).sort();
			return ok(days.at(0) ?? null);
		},
		/** The original file of one activity. */
		async fitFile(_connection, id) {
			calls.fitFile.push(id);
			return answers.files?.[id] ?? err(`No file for ${id}.`);
		},
		/** The generated FIT files of several activities in one bulk request. */
		async fitFiles(_connection, ids) {
			calls.fitFiles.push([...ids]);
			return answers.fitFiles ?? err('No bulk answer scripted.');
		},
		/** The planned workouts in a period, in one event category. */
		async plannedWorkouts(_connection, oldest, newest, category?) {
			calls.planned.push([oldest, newest]);
			if (category === 'NOTE') return answers.plannedNotes ?? ok([]);
			return answers.planned ?? ok([]);
		},
		/** Records the bulk upsert; answers as scripted. */
		async upsertEvents(connection, events) {
			calls.upsert.push({ athleteId: connection.athleteId, events });
			return answers.upsert ?? ok(undefined);
		},
		/** Records the bulk deletion; answers as scripted. */
		async deleteEvents(connection, eventIds) {
			calls.remove.push({ athleteId: connection.athleteId, eventIds: [...eventIds] });
			return answers.remove ?? ok(undefined);
		},
		/** Records the threshold power request; answers as scripted. */
		async rideFtp(connection) {
			calls.ftp.push(connection.athleteId);
			return answers.ftp ?? ok(null);
		},
		/** The newest weight in a period. */
		async latestWeight(_connection, oldest, newest) {
			calls.weight.push([oldest, newest]);
			return answers.weight ?? ok(null);
		},
		/** All weights in a period. */
		async weights(_connection, oldest, newest) {
			calls.weights.push([oldest, newest]);
			const listed = answers.weights ?? ok([]);
			if (!listed.ok) return listed;
			return ok(listed.value.filter(({ day }) => day >= oldest && day <= newest));
		},
		/** The morning measurements in a period. */
		async wellness(_connection, oldest, newest) {
			calls.wellness.push([oldest, newest]);
			return answers.wellness ?? ok([]);
		}
	};
	return { gateway, calls };
}
