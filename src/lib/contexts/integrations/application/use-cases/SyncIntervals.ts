// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps this device and Intervals.icu alike in the background.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { ImportLock } from '$lib/shared-kernel/import-lock';
import { localDay } from '../../domain/history';
import {
	firstSyncDay,
	holdsForEveryRequest,
	isRefused,
	nextLocalDayStart,
	PLAN_ELSEWHERE,
	RIDE_RUNNING,
	syncDue,
	type SyncOutcome,
	type SyncStatus
} from '../../domain/sync';
import { SYNC_BUDGET_EXHAUSTED } from '../../domain/sync-budget';
import type {
	Clock,
	ConnectionStore,
	ImportStateStore,
	ItemResult,
	RideInProgress,
	SyncStatusStore,
	UploadCandidates,
	UploadLedger
} from '../../domain/ports';
import type { HistoryImport } from './ImportHistory';
import type { PlanSyncOutcome } from './SyncPlanToIntervals';
import '../../domain/events';

/** The athlete-facing operations one sync runs, in order; each reports its own failure. */
export type SyncOperations = Readonly<{
	/** Fetches new activities. */
	importHistory: (input: { from: string; signal: AbortSignal }) => Promise<Result<HistoryImport>>;
	/** Pushes the coach's plan to the calendar. */
	syncPlan: () => Promise<Result<PlanSyncOutcome | null>>;
	/** Fetches the planned workouts; a background run reuses a fresh copy. */
	refreshPlanned: (input?: {
		force?: boolean;
	}) => Promise<Result<Readonly<{ workouts: readonly unknown[] }>>>;
	/** Fetches threshold power and weight; a background run reuses a fresh FTP marker. */
	importThresholds: (input?: { force?: boolean }) => Promise<Result<unknown>>;
	/** Optional extra steps (wellness), run after thresholds and before uploads. */
	more: readonly (() => Promise<Result<unknown>>)[];
	/** Sends one activity. */
	upload: (activityId: ID) => Promise<ItemResult<unknown>>;
}>;

/**
 * Sync with Intervals.icu in the background, as a saved key allows (AGENTS.md rule 3): import
 * new activities (resuming the history import, or the last week the first time), push the
 * coach's plan to the calendar, refresh the planned workouts, thresholds and weight, then upload
 * every activity recorded here since the key was saved that this athlete does not have yet. One
 * run at a time over all open tabs: when another tab imports, this run skips its turn. Never
 * during a ride, and a ride that starts stops the run before its next request. A failure that
 * holds for every request ends the run (holdsForEveryRequest); a step or an activity that fails
 * alone is passed over, so the rest still comes in. The first problem is returned and kept for the
 * Settings panel; a refused key stops syncing until the athlete connects again. Without a key, or
 * when the last run is under an hour old, nothing happens (`ok(null)`); `force` skips the hour.
 *
 * Request budget (owner decision D6, phase 2b, raised to 1000/day on 2026-12-31): every HTTP
 * request of an OAuth connection is counted per local day in the gateway (intervals.http.ts),
 * which refuses requests without network I/O once the daily budget is spent; an exhausted
 * budget fails the run with SYNC_BUDGET_EXHAUSTED and defers it until next local midnight.
 * Request count per run (measured with the scripted gateway in module.test.ts): a steady-state
 * run makes 2-3 requests (the 7-day activity recheck, the incremental wellness read, and
 * occasionally the throttled planned-workouts and FTP reads); the first run after connecting
 * adds the one-time past-weights request. Heavy runs add one bulk FIT archive per batch of
 * pending files (or one file at a time when the archive fails or leaves an activity out),
 * one upload per recorded activity and one bulk plan delete.
 */
export function SyncIntervals(
	deps: {
		/** Keeps the key. */
		store: ConnectionStore;
		/** Remembers how far the import got. */
		state: ImportStateStore;
		/** Remembers how the last sync went. */
		status: SyncStatusStore;
		/** Remembers what was sent. */
		ledger: UploadLedger;
		/** Finds activities that still have to be sent. */
		candidates: UploadCandidates;
		/** One import at a time over all open tabs. */
		lock: ImportLock;
		/** Announces that a sync is done. */
		bus: EventBus;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	},
	ops: SyncOperations
) {
	let running: Promise<Result<SyncOutcome | null>> | null = null;

	/** Does one sync; does nothing during a ride or without a key. */
	async function run(force: boolean, signal: AbortSignal): Promise<Result<SyncOutcome | null>> {
		if (deps.riding()) return ok(null);
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		const connection = linked.value;
		if (!connection) return ok(null);
		const previous = deps.status.read();
		if (!previous.ok) return previous;
		const now = deps.clock.now();
		if (!syncDue(previous.value, connection.athleteId, connection.connectedAt, now, force))
			return ok(null);
		const own = previous.value?.athleteId === connection.athleteId ? previous.value : null;
		const started: SyncStatus = {
			athleteId: connection.athleteId,
			lastRunAt: now,
			lastOkAt: own?.lastOkAt ?? null,
			lastError: null,
			refused: false,
			deferredUntil: own?.deferredUntil ?? null
		};
		const kept = deps.status.write(started);
		if (!kept.ok) return kept;
		/** Stores what went wrong, so Settings can show it. */
		const fail = (message: string): Result<SyncOutcome | null> => {
			// An exhausted OAuth budget defers the whole sync until next local midnight; any
			// other failure keeps a deferral that is already active.
			const deferredUntil =
				message === SYNC_BUDGET_EXHAUSTED
					? nextLocalDayStart(deps.clock.now())
					: started.deferredUntil;
			deps.status.write({
				...started,
				lastError: message,
				refused: isRefused(message),
				deferredUntil
			});
			return err(message);
		};
		/** True when a ride has started meanwhile, or the athlete started another import. */
		const paused = () => deps.riding() || signal.aborted;
		let problem: string | null = null;
		let stepFailed = false;
		/** Notes what one step could not do; true when no later step can work either. */
		const ends = (message: string): boolean => {
			problem ??= message;
			stepFailed = true;
			return holdsForEveryRequest(message);
		};
		/** Ends the run early: a ride is no failure, anything else is. */
		const end = (message: string) => (message === RIDE_RUNNING ? ok(null) : fail(message));

		const state = deps.state.read();
		if (!state.ok) return fail(state.error);
		const from =
			state.value?.athleteId === connection.athleteId
				? state.value.from
				: firstSyncDay(localDay(now));
		const imported = await ops.importHistory({ from, signal });
		const stopped = imported.ok ? imported.value.stopped : null;
		const broken = !imported.ok
			? imported.error
			: stopped?.why === 'failure'
				? stopped.message
				: null;
		if (broken !== null && ends(broken)) return end(broken);
		if (paused()) return ok(null);

		const planSync = await ops.syncPlan();
		// Another device's plan on the calendar waits for the athlete; trying again soon is no use.
		if (!planSync.ok && planSync.error === PLAN_ELSEWHERE) problem ??= planSync.error;
		else if (!planSync.ok && ends(planSync.error)) return end(planSync.error);
		if (paused()) return ok(null);

		const planned = await ops.refreshPlanned();
		if (!planned.ok && ends(planned.error)) return end(planned.error);
		for (const step of [ops.importThresholds, ...ops.more]) {
			if (paused()) return ok(null);
			const done = await step();
			if (!done.ok && ends(done.error)) return end(done.error);
		}
		if (paused()) return ok(null);

		const listed = await deps.candidates.list(connection.connectedAt);
		if (!listed.ok) return fail(listed.error);
		const ledger = deps.ledger.list();
		if (!ledger.ok) return fail(ledger.error);
		const sent = new Set(
			ledger.value
				.filter((row) => row.athleteId === connection.athleteId)
				.map((row) => row.activityId)
		);
		let uploaded = 0;
		const failed = imported.ok ? imported.value.failed : 0;
		if (failed)
			problem ??= `Could not import ${failed} ${failed === 1 ? 'activity' : 'activities'} from Intervals.icu.`;
		let serverErrors = 0;
		for (const id of listed.value) {
			if (sent.has(id)) continue;
			if (paused()) return ok(null);
			const done = await ops.upload(id);
			if (done.ok) {
				uploaded++;
				serverErrors = 0;
				continue;
			}
			if (done.scope === 'server') serverErrors++;
			if (!done.scope || serverErrors > 1) return end(done.error);
			problem ??= done.error;
		}

		const outcome: SyncOutcome = {
			imported: imported.ok ? imported.value.imported : 0,
			uploaded,
			plannedWorkouts: planned.ok ? planned.value.workouts.length : 0,
			planPushed: (planSync.ok && planSync.value?.pushed) || 0,
			planDeleted: (planSync.ok && planSync.value?.deleted) || 0
		};
		deps.status.write({
			...started,
			// A step that failed is tried again soon; an activity that failed alone is not.
			...(!stepFailed && { lastOkAt: deps.clock.now() }),
			lastError: problem,
			deferredUntil: null
		});
		deps.bus.emit('IntervalsSynced', outcome);
		return stepFailed && problem !== null ? err(problem) : ok(outcome);
	}

	return (input: { force?: boolean } = {}): Promise<Result<SyncOutcome | null>> => {
		if (running) return running;
		running = deps.lock
			.attempt((signal) => run(input.force === true, signal))
			.then((done) => done ?? ok(null))
			.catch((cause: unknown) => err(`Intervals.icu sync failed: ${String(cause)}`))
			.finally(() => (running = null));
		return running;
	};
}
