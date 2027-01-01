// SPDX-License-Identifier: Apache-2.0
/**
 * @file Pushes the coach's plan to the Intervals.icu calendar: future planned sessions become
 * WORKOUT events with their external IDs, workout files ride along when one can be encoded, one
 * NOTE-category manifest event carries the full plan JSON, and stale marked events are deleted.
 * Never during a ride, never without a key, and only events carrying TMW's prefix are ever
 * written or deleted.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { localDay, type Day } from '../../domain/history';
import type { StoredConnection } from '../../domain/model';
import {
	encodeManifestPayload,
	eventDayRange,
	planDeleteWindow,
	planExternalId,
	planManifestExternalId,
	planOfExternalId,
	plansFromElsewhere,
	planToEvents,
	staleRemoteIds,
	type PlannedEventDraft
} from '../../domain/plan-sync';
import type { PlannedWorkout } from '../../domain/planned';
import { PLAN_ELSEWHERE, RIDE_RUNNING } from '../../domain/sync';
import { encodeWorkoutFile } from '../../domain/workout-file';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	PlanSource,
	PlanSyncStore,
	RideInProgress,
	WorkoutExportSource
} from '../../domain/ports';
import '../../domain/events';

/** At most this many stale events are deleted per run; the rest wait for the next run. */
export const PLAN_DELETE_CAP = 20;

/** What one plan push did; skipped names every session or file left out, with its reason. */
export type PlanSyncOutcome = Readonly<{
	/** Events created or updated, including the plan manifest. */
	pushed: number;
	/** Stale marked events deleted. */
	deleted: number;
	/** Sessions, workouts or files left out, each with a reason. */
	skipped: readonly string[];
}>;

/**
 * Push the newest coach plan to Intervals.icu. Without a change (same athlete, plan and revision
 * in the PlanSyncStore) nothing is sent unless `force` asks; an import writes that marker too, so
 * a fresh instance never re-pushes the plan it just imported. Sessions whose workout cannot be
 * read locally are deferred: their existing remote events are left untouched (a local read
 * failure never deletes remote data), the manifest is not rewritten without them, and the store
 * is not written, so the next run retries. A plan with no pushable sessions still clears its
 * stale marked events; no local plan at all clears every marked event once, when a marker exists
 * (a reset), and then clears the marker. The marker says whether every stale event is gone and
 * nothing is deferred, so a capped or failed delete is retried instead of being forgotten. A ride
 * that starts stops the run before its next request.
 *
 * The calendar holds one plan. When another device of the athlete put a different plan there, the
 * push stops with PLAN_ELSEWHERE before it writes anything; only `replace` takes its place. A
 * reset leaves such a plan alone too.
 */
export const SyncPlanToIntervals = (deps: {
	/** Talks to Intervals.icu. */
	gateway: IntervalsGateway;
	/** Keeps the key. */
	store: ConnectionStore;
	/** Reads the newest coach plan. */
	planSource: PlanSource;
	/** Reads workout structures for the files. */
	workoutExport: WorkoutExportSource;
	/** Remembers the last pushed revision. */
	planSync: PlanSyncStore;
	/** The current time. */
	clock: Clock;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
	/** Announces that a push finished. */
	bus: EventBus;
}) => {
	let running: Promise<Result<PlanSyncOutcome | null>> | null = null;

	/** Every event in the stretch, in both categories a plan is written in. */
	const listRemote = async (
		connection: StoredConnection,
		{ oldest, newest }: { oldest: Day; newest: Day }
	): Promise<Result<readonly PlannedWorkout[]>> => {
		const workouts = await deps.gateway.plannedWorkouts(connection, oldest, newest);
		if (!workouts.ok) return workouts;
		const notes = await deps.gateway.plannedWorkouts(connection, oldest, newest, 'NOTE');
		return notes.ok ? ok([...workouts.value, ...notes.value]) : notes;
	};

	/**
	 * Deletes the marked events outside `desired`, capped per run, in one bulk request;
	 * failures are collected in `skipped`, never thrown.
	 */
	const deleteStale = async (
		connection: StoredConnection,
		remote: readonly PlannedWorkout[],
		desired: ReadonlySet<string>,
		skipped: string[]
	): Promise<{ deleted: number; remaining: number }> => {
		const stale = staleRemoteIds(remote, desired);
		const capped = stale.slice(0, PLAN_DELETE_CAP);
		if (capped.length === 0) return { deleted: 0, remaining: 0 };
		// One bulk request deletes the capped stretch. A ride that started stops the run
		// before the request; a failure is reported and retried next run, never forgotten.
		if (deps.riding()) return { deleted: 0, remaining: stale.length };
		const removed = await deps.gateway.deleteEvents(connection, capped);
		if (!removed.ok) {
			skipped.push(`Could not delete ${capped.length} stale event(s): ${removed.error}`);
			return { deleted: 0, remaining: stale.length };
		}
		return { deleted: capped.length, remaining: stale.length - capped.length };
	};

	/**
	 * No local plan but a marker for this account: a reset removes the marked events from the
	 * calendar, capped per run, and clears the marker once clean. A plan that another device put
	 * there since stays.
	 */
	const cleanup = async (
		connection: StoredConnection,
		range: { oldest: Day; newest: Day },
		ours: ReadonlySet<string>,
		today: Day
	): Promise<Result<PlanSyncOutcome>> => {
		const skipped: string[] = [];
		const listed = await listRemote(connection, range);
		if (!listed.ok) return listed;
		const elsewhere = plansFromElsewhere(listed.value, ours, today);
		const removable = listed.value.filter(
			({ externalId }) => !elsewhere.has((externalId && planOfExternalId(externalId)) ?? '')
		);
		const removed = await deleteStale(connection, removable, new Set<string>(), skipped);
		if (removed.remaining > 0) {
			skipped.push(`${removed.remaining} stale event(s) remain; the next sync retries them.`);
		} else {
			const cleared = deps.planSync.write(null);
			if (!cleared.ok) return cleared;
		}
		const outcome: PlanSyncOutcome = { pushed: 0, deleted: removed.deleted, skipped };
		deps.bus.emit('IntervalsPlanSynced', { pushed: 0, deleted: outcome.deleted, skipped });
		return ok(outcome);
	};

	/** Does one push; a call that arrives while one runs shares its result. */
	const run = async (input: {
		force?: boolean;
		replace?: boolean;
		today?: Day;
	}): Promise<Result<PlanSyncOutcome | null>> => {
		if (deps.riding()) return err(RIDE_RUNNING);
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const connection = linked.value;
		const today = input.today ?? localDay(deps.clock.now());
		const previous = deps.planSync.read();
		if (!previous.ok) return previous;
		const state = previous.value;
		// The delete listings reach the marker's recorded event days, not just a sliding window.
		const deleteRange = planDeleteWindow(today, state);
		const found = await deps.planSource.latest();
		if (!found.ok) return found;
		const plan = found.value;
		const own = state?.athleteId === connection.athleteId ? state : null;
		/** The plans this device put on the calendar. */
		const ours = new Set(own ? [own.planId, ...(own.unfinished ?? [])] : []);
		// No local plan: nothing to push. With a marker for this account, a reset cleans every
		// marked event off the calendar and then clears the marker; without one, this account
		// never had our events and there is nothing to do.
		if (!plan) {
			if (!own) return ok(null);
			return cleanup(connection, deleteRange, ours, today);
		}
		if (
			!input.force &&
			own &&
			!own.unfinished &&
			own.planId === plan.id &&
			own.revision === plan.revision
		)
			return ok(null);

		// Look before writing: the calendar may hold the plan of another device.
		const listed = await listRemote(connection, deleteRange);
		if (!listed.ok) return listed;
		ours.add(plan.id);
		const elsewhere = plansFromElsewhere(listed.value, ours, today);
		if (elsewhere.size > 0 && !input.replace) return err(PLAN_ELSEWHERE);
		for (const id of elsewhere) ours.add(id);
		if (deps.riding()) return err(RIDE_RUNNING);

		// Resolve every referenced workout once; an unreadable one skips its sessions with a reason.
		const ids = [...new Set(plan.sessions.map((session) => session.workoutId))];
		const exported = await deps.workoutExport.get(ids);
		if (!exported.ok) return exported;
		const byId = new Map(exported.value.map((workout) => [workout.id, workout]));
		const names = new Map<string, string>();
		const skipped: string[] = [];
		for (const id of ids) {
			const workout = byId.get(id);
			if (workout) names.set(id, workout.name);
			else skipped.push(`Workout "${id}" could not be read; its sessions are skipped.`);
		}
		const distances = new Map<string, number>();
		for (const workout of exported.value) {
			if (workout.sport !== 'swim' || !workout.steps.length) continue;
			let metres = 0;
			let known = true;
			for (const step of workout.steps) {
				if (!('metres' in step) || typeof step.metres !== 'number') {
					known = false;
					break;
				}
				metres += step.metres;
			}
			if (known) distances.set(workout.id, metres);
		}
		const mapped = planToEvents(plan, names, today, distances);
		skipped.push(...mapped.skipped);
		// Deferred sessions would be pushed but their workout cannot be read locally. Their
		// remote events stay desired (never deleted over a local read failure), the manifest is
		// not rewritten without them, and the store stays unwritten so the next run retries.
		const deferred = new Set(mapped.deferred);
		if (deferred.size > 0)
			skipped.push(
				`${deferred.size} session(s) could not be read locally; their calendar events were left untouched and the next sync retries.`
			);

		// Attach a workout file to each event when its workout can be encoded; otherwise the
		// event goes without a file and the reason is reported, never faked.
		const meta = new Map<string, { sessionId: string; workout: (typeof exported.value)[number] }>();
		for (const session of plan.sessions) {
			const workout = byId.get(session.workoutId);
			if (workout)
				meta.set(planExternalId(plan.id, session.id), { sessionId: session.id, workout });
		}
		const drafts: PlannedEventDraft[] = [];
		for (const event of mapped.events) {
			// Every mapped event references a readable workout, so meta always holds its entry.
			const known = meta.get(event.externalId)!;
			const encoded = encodeWorkoutFile(known.workout);
			if ('filename' in encoded) {
				drafts.push({
					...event,
					filename: encoded.filename,
					fileContents: encoded.contents
				});
			} else {
				drafts.push(event);
				skipped.push(`Session ${known.sessionId}: no workout file attached (${encoded.skip})`);
			}
		}

		// One NOTE-category manifest event per plan carries the full plan JSON in its description.
		// A session's workout file replaces its description on the Intervals side, and a
		// description-only update wipes the parsed workout steps, so the plan data cannot ride on
		// the session events themselves. The manifest is rewritten only when nothing is deferred,
		// so it never loses a session whose workout could not be read; with no pushable sessions
		// at all it is not pushed either, and the stale-delete below removes the previous one.
		const manifestId = planManifestExternalId(plan.id);
		if (drafts.length > 0 && deferred.size === 0) {
			drafts.push({
				externalId: manifestId,
				category: 'NOTE',
				day: today,
				name: 'TMW plan data',
				type: null,
				movingSeconds: null,
				load: null,
				description: encodeManifestPayload(plan, mapped.sessions)
			});
		}

		// Bulk-upsert keeps the stable external ids, so updates and workout-file changes replace
		// the remote events instead of creating duplicates.
		if (drafts.length > 0) {
			const upserted = await deps.gateway.upsertEvents(connection, drafts);
			if (!upserted.ok) return upserted;
		}

		// Delete the marked events this plan no longer pushes — stale sessions and stale
		// manifests of removed plans alike — but never a deferred session's event or, while
		// sessions exist, the previous manifest: both stay desired even when not upserted.
		const desired = new Set(drafts.map((draft) => draft.externalId));
		for (const id of deferred) desired.add(id);
		if (drafts.length > 0 || deferred.size > 0) desired.add(manifestId);
		const removed = await deleteStale(connection, listed.value, desired, skipped);
		const deleted = removed.deleted;
		if (removed.remaining > 0)
			skipped.push(`${removed.remaining} stale event(s) remain; the next sync retries them.`);

		// Only a fully clean calendar with nothing deferred counts as finished; otherwise the
		// next run pushes again, and still knows which plans this device put there.
		const finished = removed.remaining === 0 && deferred.size === 0;
		const reach = drafts.map((draft) => draft.day);
		if (!finished && own?.oldestDay) reach.push(own.oldestDay);
		if (!finished && own?.newestDay) reach.push(own.newestDay);
		const written = deps.planSync.write({
			athleteId: connection.athleteId,
			planId: plan.id,
			revision: plan.revision,
			syncedAt: deps.clock.now(),
			// The written day range anchors later delete listings, so nothing ages out.
			...eventDayRange(today, reach),
			...(!finished && { unfinished: [...ours] })
		});
		if (!written.ok) return written;

		const outcome: PlanSyncOutcome = { pushed: drafts.length, deleted, skipped };
		deps.bus.emit('IntervalsPlanSynced', { pushed: outcome.pushed, deleted, skipped });
		return ok(outcome);
	};
	return (input: { force?: boolean; replace?: boolean; today?: Day } = {}) => {
		if (running) return running;
		running = run(input)
			.catch((cause: unknown) => err(`Intervals.icu plan sync failed: ${String(cause)}`))
			.finally(() => (running = null));
		return running;
	};
};
