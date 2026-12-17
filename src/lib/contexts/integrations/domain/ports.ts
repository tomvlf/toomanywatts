// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { IntervalsAthlete, StoredConnection, UploadRecord } from './model';
import type { FitActivity, UploadSource } from './upload';

export type Clock = ClockPort;

/** One file for Intervals.icu, with the name and external ID it should carry. */
export type UploadFile = Readonly<{
	filename: string;
	bytes: Uint8Array<ArrayBuffer>;
	name: string;
	externalId: string;
}>;

/** Intervals.icu's answer to an upload: `created` is false when it already had the file. */
export type UploadReceipt = Readonly<{ remoteId: string | null; created: boolean }>;

/**
 * The only adapter that reaches Intervals.icu. Every call is one the athlete asked for; each
 * failure (offline, refused key, rate limit, unreadable reply) comes back as its own message.
 */
export interface IntervalsGateway {
	/** The athlete the key belongs to; also proves the key works. */
	athlete(key: string): Promise<Result<IntervalsAthlete>>;
	upload(connection: StoredConnection, file: UploadFile): Promise<Result<UploadReceipt>>;
}

/** The link and its key in this browser only: never in IndexedDB or backups. */
export interface ConnectionStore {
	read(): Result<StoredConnection | null>;
	write(connection: StoredConnection): Result<void>;
	clear(): Result<void>;
}

/** Which local activities this browser uploaded, kept beside the connection. */
export interface UploadLedger {
	list(): Result<readonly UploadRecord[]>;
	record(upload: UploadRecord): Result<void>;
}

/** One local activity's samples and positions; null when no such activity is stored. */
export interface UploadSourceReader {
	get(activityId: ID): Promise<Result<UploadSource | null>>;
}

/** Encode off the main thread: a long ride is too much work for one ride-time task. */
export interface FitEncoder {
	encode(activity: FitActivity): Promise<Result<Uint8Array<ArrayBuffer>>>;
}

/** True while a ride runs: integrations sends nothing then. */
export type RideInProgress = () => boolean;

export function memoryConnectionStore(initial: StoredConnection | null = null): ConnectionStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		write(connection) {
			stored = connection;
			return ok(undefined);
		},
		clear() {
			stored = null;
			return ok(undefined);
		}
	};
}

/** Keep one record per activity and athlete, the newest upload winning, as the local adapter does. */
export function memoryUploadLedger(initial: readonly UploadRecord[] = []): UploadLedger {
	let rows = [...initial];
	return {
		list: () => ok(rows),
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

export const memoryUploadSources = (sources: readonly UploadSource[]): UploadSourceReader => ({
	get: async (id) => ok(sources.find((source) => source.id === id) ?? null)
});

/** Encode to the sample count as one byte per sample, enough to check what was sent. */
export const fakeFitEncoder: FitEncoder = {
	encode: async (activity) =>
		activity.samples.length
			? ok(new Uint8Array(activity.samples.length))
			: err('FIT export needs a ride/run, a start time and 1 to 200000 samples.')
};

/** Answer with fixed results and record every call, without any network. */
export function scriptedIntervalsGateway(
	answers: {
		athlete?: Result<IntervalsAthlete>;
		upload?: Result<UploadReceipt>;
	} = {}
) {
	const calls: { athlete: string[]; upload: { athleteId: string; file: UploadFile }[] } = {
		athlete: [],
		upload: []
	};
	const gateway: IntervalsGateway = {
		async athlete(key) {
			calls.athlete.push(key);
			return answers.athlete ?? ok({ id: 'i1', name: 'Athlete' });
		},
		async upload(connection, file) {
			calls.upload.push({ athleteId: connection.athleteId, file });
			return answers.upload ?? ok({ remoteId: 'r1', created: true });
		}
	};
	return { gateway, calls };
}
