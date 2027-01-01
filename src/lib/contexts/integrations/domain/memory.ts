// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins that keep everything in memory, for tests only.
 */

import { err, type ID, ok, type Result } from '$lib/shared-kernel/types';
import {
	credentialSecret,
	type IntervalsAthlete,
	type OAuthClientConfig,
	type OAuthPkcePair,
	type OAuthTokenResponse,
	type PendingOAuth,
	type StoredConnection,
	type UploadRecord
} from './model';
import type { UploadSource } from './upload';
import type { BulkFitFile, Day, ImportState, LocalActivity, RemoteActivity } from './history';
import type { PlannedCalendar, PlannedWorkout } from './planned';
import type { ImportedPlanDraft, PlannedEventDraft, PlanSyncDto } from './plan-sync';
import type { WorkoutExportDto } from './workout-file';
import type { DatedThreshold } from './thresholds';
import type { SyncStatus } from './sync';
import type { SyncBudget } from './sync-budget';
import type { Weighing, WeightImport } from './weights';
import type { RemoteWellness } from './wellness';
import type {
	ActivityImporter,
	ConnectionStore,
	FitEncoder,
	ImportStateStore,
	IntervalsGateway,
	ItemResult,
	LocalActivities,
	MorningReadings,
	OAuthConfigSource,
	OAuthExchange,
	OAuthPkce,
	PastWeights,
	PendingOAuthStore,
	PlanImporter,
	PlannedStore,
	PlanSource,
	PlanSyncState,
	PlanSyncStore,
	RemoteFtp,
	RemoteFtpStore,
	RideThresholds,
	SyncBudgetStore,
	SyncStatusStore,
	UploadCandidates,
	UploadFile,
	UploadLedger,
	UploadReceipt,
	UploadSourceReader,
	WeightImportStore,
	WorkoutExportSource
} from './ports';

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

/** Fixed local activities for tests. */
export const memoryLocalActivities = (rows: readonly LocalActivity[] = []): LocalActivities => ({
	list: async () => ok(rows)
});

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

/** In-memory plan source for tests; `set` simulates a coach write between calls. */
export function memoryPlanSource(initial: PlanSyncDto | null = null): PlanSource & {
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

/** In-memory workout export source for tests; answers the requested IDs from `initial`. */
export function memoryWorkoutExportSource(
	initial: readonly WorkoutExportDto[] = []
): WorkoutExportSource {
	return {
		/** The requested workouts that `initial` holds. */
		get: async (ids) => ok(initial.filter((workout) => ids.includes(workout.id)))
	};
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
export function memoryOAuthExchange(
	answer: Result<OAuthTokenResponse> = ok({ accessToken: 'test-token-never-real' })
) {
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
