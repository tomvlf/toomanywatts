// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the athlete's activities from Intervals.icu to this device.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import {
	addDays,
	decide,
	FIT_FILE_BATCH,
	handledAs,
	IMPORT_RULES,
	isDay,
	isSettled,
	isStoredHere,
	localDay,
	MIN_WINDOW_DAYS,
	remoteKind,
	remoteSport,
	resumeFrom,
	storedActivities,
	TRUNCATION_ROWS,
	windowFrom,
	WINDOW_DAYS,
	type Day,
	type ImportState,
	type RemoteActivity,
	type Stored
} from '../../domain/history';
import type {
	ActivityImporter,
	Clock,
	ConnectionStore,
	ImportStateStore,
	IntervalsGateway,
	ItemResult,
	LocalActivities,
	RideInProgress
} from '../../domain/ports';
import '../../domain/events';

/** Live progress for the page: which window, and how far through its activities. */
export type ImportProgress = Readonly<{
	/** The first day of the stretch being read. */
	oldest: Day;
	/** The last day of the stretch being read. */
	newest: Day;
	/** Activities handled in this window so far, and how many it lists. */
	done: number;
	/** How many activities the stretch has. */
	total: number;
	/** How many were stored so far. */
	imported: number;
}>;

/** The run's honest outcome: what was stored, what was not and why, and where it stopped. */
export type HistoryImport = Readonly<{
	/** How many were stored. */
	imported: number;
	/** Already stored locally (same start and sport): not stored twice. */
	duplicates: number;
	/** How many were left out because the app cannot use them. */
	skipped: number;
	/** How many could not be read or stored. */
	failed: number;
	/** One line per activity that was not imported, with its name and day. */
	reasons: readonly string[];
	/** The last day fully imported, or null when no window finished. */
	through: Day | null;
	/** True when the import reached today. */
	complete: boolean;
	/** Why the run stopped early; null when complete. Only a failure needs the athlete. */
	stopped: Readonly<{ why: 'failure' | 'stop' | 'ride'; message: string }> | null;
}>;
/** Why a run stopped. */
type Stop = NonNullable<HistoryImport['stopped']>;
/** A stop because of an error, with its message. */
const failure = (message: string): Stop => ({ why: 'failure', message });

/**
 * Import the athlete's Intervals.icu history in windows (WINDOW_DAYS, halved when a list
 * reply looks truncated), oldest first, activity files through the local importer. When
 * several files are pending, one bulk archive request carries up to FIT_FILE_BATCH of them;
 * a single file, a failed archive or an activity the archive leaves out (Strava-sourced
 * ones, per the API doc) is fetched one at a time, so the import never depends on the bulk
 * optimization (owner decision 2026-12-31). Progress is saved after every activity, so a
 * stop, a closed tab or a failure resumes where it was, and no activity is fetched twice.
 * The run stops at the first failure that holds for every request (offline, refused key, rate
 * limit, full storage), when a ride starts or when the athlete stops it. An activity whose file
 * Intervals.icu cannot deliver is listed and passed over; after a server error only when the
 * next run fails on it again.
 * An activity that is on this device already, by its start and sport, is never fetched.
 * All files of a run are one local import, finished however the run ends.
 */
export const ImportHistory = (deps: {
	/** Talks to Intervals.icu. */
	gateway: IntervalsGateway;
	/** Keeps the key. */
	store: ConnectionStore;
	/** Remembers how far the import got. */
	state: ImportStateStore;
	/** Stores an activity on this device. */
	importer: ActivityImporter;
	/** The activities that are here already. */
	local: LocalActivities;
	/** Announces the progress. */
	bus: EventBus;
	/** The current time. */
	clock: Clock;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
}) => {
	let running = false;
	return async (input: {
		from: Day;
		signal?: AbortSignal;
		onProgress?: (progress: ImportProgress) => void;
	}): Promise<Result<HistoryImport>> => {
		if (running) return err('An import is already running.');
		if (!isDay(input.from)) return err('Choose the first day to import.');
		const today = localDay(deps.clock.now());
		if (input.from > today) return err('The first day to import cannot be in the future.');
		if (deps.riding()) return err('Importing waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		const connection = linked.value;
		if (!connection) return err('Connect Intervals.icu in Settings first.');
		const read = deps.state.read();
		if (!read.ok) return read;
		running = true;
		const previous = read.value?.athleteId === connection.athleteId ? read.value : null;
		const { start, next } = resumeFrom(previous, input.from, today);
		const retake = previous
			? previous.rules === IMPORT_RULES
				? (previous.retake ?? [])
				: (['swim'] as const)
			: [];
		let state: ImportState = {
			athleteId: connection.athleteId,
			from: previous && previous.from < input.from ? previous.from : input.from,
			next,
			seen: previous?.seen ?? [],
			rules: IMPORT_RULES,
			...(retake.length ? { retake } : {}),
			...(previous?.retaken?.length ? { retaken: previous.retaken } : {}),
			// Catching up until a run has reached today; a finished import stays finished,
			// and a legacy state without the field counts as catching up (owner decision D7).
			initial: previous?.initial !== false
		};
		const seen = new Set(state.seen);
		const retaken = new Set<string>(previous?.retaken ?? []);
		/** Whether changed import rules require this already-seen activity to be fetched again. */
		const mustRetake = (row: RemoteActivity) => {
			const sport = remoteSport(row.type);
			return !!sport && !!state.retake?.includes(sport) && !retaken.has(handledAs(row));
		};
		/** Whether this activity was already handled and does not need the new swim rules. */
		const alreadyHandled = (row: RemoteActivity) =>
			seen.has(handledAs(row)) && !mustRetake(row);
		/** Clear one-time retake bookkeeping after the import catches up to today. */
		const withoutRetake = (current: ImportState): ImportState => {
			const copy = { ...current };
			delete copy.retake;
			delete copy.retaken;
			return copy;
		};
		// Bulk download state for the whole run: bytes a bulk archive carried, the ids a
		// bulk call already covered, and whether bulk has failed. A failed or partial
		// archive never breaks the import — those files come one at a time, as before.
		const bulkBytes = new Map<string, Uint8Array<ArrayBuffer>>();
		const bulkTried = new Set<string>();
		let bulkDown = false;
		const totals = { imported: 0, duplicates: 0, skipped: 0, failed: 0 };
		const reasons: string[] = [];
		let through: Day | null = null;

		const stuck = previous?.stuck;
		/** Remembers how far the import has come, so it can go on later. */
		const save = (at?: string): Result<void> => {
			const copy = { ...state, seen: [...seen] };
			if (at) copy.stuck = at;
			else delete copy.stuck;
			if (retaken.size) copy.retaken = [...retaken];
			else delete copy.retaken;
			state = copy;
			return deps.state.write(state);
		};
		/** Ends the import and says whether everything is in. */
		const finish = (stopped: Stop | null): Result<HistoryImport> => {
			const complete = stopped === null;
			deps.bus.emit('IntervalsHistoryImported', { imported: totals.imported, through, complete });
			return ok({ ...totals, reasons, through, complete, stopped });
		};
		/** The reason to stop now: the athlete pressed stop or a ride began. Null means go on. */
		const interrupted = (): Stop | null =>
			input.signal?.aborted
				? { why: 'stop', message: 'Stopped. The import continues from here next time.' }
				: deps.riding()
					? {
							why: 'ride',
							message: 'Paused for the ride. The import continues from here next time.'
						}
					: null;

		/** An answer of Intervals.icu, or null as soon as the import is asked to stop. */
		const unlessStopped = <T>(answer: Promise<T>): Promise<T | null> => {
			const { signal } = input;
			if (!signal) return answer;
			return new Promise((resolve, reject) => {
				/** Goes on without the answer. */
				const stop = () => resolve(null);
				if (signal.aborted) stop();
				signal.addEventListener('abort', stop, { once: true });
				answer.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
			});
		};

		/** Goes through the history one period at a time. */
		const importWindows = async (): Promise<Result<HistoryImport>> => {
			// Windows start at WINDOW_DAYS and halve when a list reply looks truncated by a
			// server row cap (TRUNCATION_ROWS rows or more), so no activity is silently
			// missed; the smaller size holds for the rest of the run (owner decision
			// 2026-12-31, sync efficiency).
			let windowDays = WINDOW_DAYS;
			let at = start;
			let stored: Stored | null = null;
			/** The activities this run stored, or found stored after reading their file. */
			const arrived = new Set<string>();
			for (
				let window = windowFrom(at, today, windowDays);
				window;
				window = windowFrom(at, today, windowDays)
			) {
				const pause = interrupted();
				if (pause) return finish(pause);
				const listed = await unlessStopped(
					deps.gateway.activities(connection, window.oldest, window.newest)
				);
				if (!listed) return finish(interrupted());
				if (!listed.ok) return finish(failure(listed.error));
				if (listed.value.length >= TRUNCATION_ROWS && windowDays > MIN_WINDOW_DAYS) {
					// Possibly cut off by a server row cap: retry this stretch in smaller
					// windows. The day has not moved, so the loop re-derives it smaller.
					windowDays = Math.max(MIN_WINDOW_DAYS, Math.floor(windowDays / 2));
					continue;
				}
				// Oldest first, so a stopped run has imported a contiguous stretch of history.
				const rows = [...listed.value].sort((a, b) => a.startLocal.localeCompare(b.startLocal));
				if (!stored) {
					const here = await deps.local.list();
					if (!here.ok) return finish(failure(here.error));
					stored = storedActivities(here.value);
				}
				const known = stored;
				let done = 0;
				/** Tells the screen how far it is. */
				const report = () =>
					input.onProgress?.({
						oldest: window!.oldest,
						newest: window!.newest,
						done,
						total: rows.length,
						imported: totals.imported
					});
				report();
				/** The file of one activity: from a bulk archive when it carries one, else alone. */
				const fileOf = async (
					row: RemoteActivity
				): Promise<ItemResult<Uint8Array<ArrayBuffer>>> => {
					const carried = bulkBytes.get(row.id);
					if (carried) {
						bulkBytes.delete(row.id);
						return ok(carried);
					}
					if (bulkDown || bulkTried.has(row.id)) return deps.gateway.fitFile(connection, row.id);
					// One bulk request for this row and the next pending ones. A single file is
					// cheaper one at a time, and a failed or partial archive never breaks the
					// import: those files come one at a time, as before (owner decision
					// 2026-12-31, bulk FIT download).
					const ids: string[] = [];
					for (const candidate of rows) {
						if (ids.length >= FIT_FILE_BATCH) break;
						if (alreadyHandled(candidate) || bulkTried.has(candidate.id)) continue;
						if (decide(candidate, known).kind === 'skip' || isStoredHere(candidate, known))
							continue;
						ids.push(candidate.id);
					}
					if (ids.length < 2) return deps.gateway.fitFile(connection, row.id);
					const bulk = await deps.gateway.fitFiles(connection, ids);
					for (const id of ids) bulkTried.add(id);
					if (bulk.ok) for (const entry of bulk.value) bulkBytes.set(entry.id, entry.bytes);
					else bulkDown = true;
					const got = bulkBytes.get(row.id);
					if (got) {
						bulkBytes.delete(row.id);
						return ok(got);
					}
					// The archive did not carry this activity (the API leaves Strava-sourced
					// ones out): fetch it one at a time.
					return deps.gateway.fitFile(connection, row.id);
				};
				for (const row of rows) {
					if (alreadyHandled(row)) {
						done++;
						continue;
					}
					const pause = interrupted();
					if (pause) return finish(pause);
					const label = `${row.name ?? 'Activity'} (${row.startLocal.slice(0, 10)})`;
					const decision = decide(row, known);
					if (decision.kind === 'skip') {
						totals.skipped++;
						reasons.push(`${label}: ${decision.reason}`);
					} else if (isStoredHere(row, known)) {
						totals.duplicates++;
						reasons.push(`${label}: Already imported.`);
					} else {
						const file = await unlessStopped(fileOf(row));
						// Somebody else has the turn now: store nothing more, not even the progress.
						if (!file) return finish(interrupted());
						if (!file.ok) {
							const passed =
								file.scope === 'activity' || (file.scope === 'server' && row.id === stuck);
							if (!passed) {
								const kept = file.scope ? save(row.id) : ok(undefined);
								return finish(failure(kept.ok ? file.error : kept.error));
							}
							totals.failed++;
							reasons.push(`${label}: ${file.error}`);
						} else {
							const saved = await deps.importer.importFile(`intervals-${row.id}.fit`, file.value, {
								title: row.name ?? undefined,
								kind: remoteKind(row.type)
							});
							if (!saved.ok) return finish(failure(saved.error));
							if (saved.value.unsaved)
								return finish(failure(saved.value.reasons[0] ?? 'The activity was not stored.'));
							if (saved.value.imported || saved.value.duplicates) arrived.add(row.id);
							totals.imported += saved.value.imported;
							totals.duplicates += saved.value.duplicates;
							totals.skipped += saved.value.skipped;
							totals.failed += saved.value.failed;
							for (const reason of saved.value.reasons) reasons.push(`${label}: ${reason}`);
						}
					}
					if (mustRetake(row)) retaken.add(handledAs(row));
					seen.add(handledAs(row));
					done++;
					const kept = save();
					if (!kept.ok) return finish(failure(`Progress could not be saved: ${kept.error}`));
					report();
				}
				// The list keeps only what the next runs need: an old day is not listed again, and
				// what is here or never imported is recognized without it. What is not here stays
				// on it, such as an activity the athlete deleted.
				for (const row of rows) {
					const settled = isSettled(row.startLocal.slice(0, 10), today);
					const plain =
						arrived.has(row.id) || decide(row, known).kind === 'skip' || isStoredHere(row, known);
					if (!settled || !plain) continue;
					seen.delete(row.id);
					seen.delete(handledAs(row));
				}
				at = addDays(window.newest, 1);
				// Reaching today ends the catch-up: from the next run on, every request spends
				// from the daily budget again (owner decision D7). Legacy states without the
				// field are cleared here too.
				if (window.newest === today) retaken.clear();
				state = {
					...(window.newest === today ? withoutRetake(state) : state),
					next: at > state.next ? at : state.next,
					...(window.newest === today && state.initial !== false ? { initial: false } : {})
				};
				const kept = save();
				if (!kept.ok) return finish(failure(`Progress could not be saved: ${kept.error}`));
				through = window.newest;
			}
			return finish(null);
		};
		try {
			return await importWindows();
		} finally {
			// One run for the whole history: analysis and the FTP estimate start once, now.
			running = false;
			await deps.importer.finish();
		}
	};
};
