// SPDX-License-Identifier: Apache-2.0
/**
 * @file Imports a coach plan from the Intervals.icu calendar on a fresh instance: the NOTE-category
 * manifest events carry the full plan JSON, the newest plan wins, and the write stays in Coaching's
 * own command. Never during a ride, never without a key, and never when a local plan already exists.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { addDays, localDay } from '../../domain/history';
import {
	isManifestExternalId,
	manifestToPlanDraft,
	newestManifest,
	parseManifestPayload,
	PLAN_MANIFEST_DAYS_BACK,
	PLAN_SYNC_DAYS_AHEAD,
	type PlanManifestPayload
} from '../../domain/plan-sync';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	PlanImporter,
	PlanSource,
	PlanSyncStore,
	RideInProgress
} from '../../domain/ports';
import '../../domain/events';

/** What one import did; skipped names marked events or plans that were left out, with reasons. */
export type PlanImportOutcome = Readonly<{
	/** The imported plan's ID, kept from the remote. */
	planId: ID;
	/** How many sessions the imported plan holds. */
	sessions: number;
	/** Damaged manifests or older plans left out, each with a reason. */
	skipped: readonly string[];
}>;

/**
 * Import the newest Too Many Watts plan found on the Intervals.icu calendar into Coaching. Remote
 * data is untrusted: a manifest that cannot be parsed is reported and left out, and only a fully
 * readable manifest takes part in the reconstruction. "Newest" means latest generation time, never
 * a revision number compared across plans. The search reaches PLAN_MANIFEST_DAYS_BACK back because
 * the manifest is dated at its last push and an unchanged plan is never re-pushed. After a
 * successful import the PlanSyncStore marks the imported revision as already on the remote
 * calendar, so the next background sync does not push until the local plan changes.
 */
export const ImportPlanFromIntervals =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key. */
		store: ConnectionStore;
		/** Checks whether a local plan already exists. */
		planSource: PlanSource;
		/** Saves the imported plan through Coaching's command. */
		planImporter: PlanImporter;
		/** Remembers the pushed or imported revision. */
		planSync: PlanSyncStore;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
		/** Announces that a plan was imported. */
		bus: EventBus;
	}) =>
	async (): Promise<Result<PlanImportOutcome>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const connection = linked.value;
		const existing = await deps.planSource.latest();
		if (!existing.ok) return existing;
		if (existing.value)
			return err('A coaching plan already exists on this device. Reset it before importing.');
		const now = deps.clock.now();
		const today = localDay(now);
		const oldest = addDays(today, -PLAN_MANIFEST_DAYS_BACK);
		const newest = addDays(today, PLAN_SYNC_DAYS_AHEAD);
		// Only NOTE events can carry a plan manifest; session events are WORKOUT category.
		const remote = await deps.gateway.plannedWorkouts(connection, oldest, newest, 'NOTE');
		if (!remote.ok) return remote;

		// Only a readable manifest makes an event part of the import; anything else is not ours.
		const payloads: PlanManifestPayload[] = [];
		const skipped: string[] = [];
		for (const event of remote.value) {
			if (event.externalId === null || !isManifestExternalId(event.externalId)) continue;
			const parsed = parseManifestPayload(event.description);
			if (!parsed.ok || parsed.value === null) {
				skipped.push(
					`The plan manifest "${event.name}" is damaged: ${parsed.ok ? 'it has no description' : parsed.error}`
				);
				continue;
			}
			payloads.push(parsed.value);
		}
		// Several plans on the remote: the newest wins, the others are reported as left out.
		// No readable manifest at all answers null here.
		const best = newestManifest(payloads);
		if (best === null)
			return err(
				skipped.length > 0
					? `No readable Too Many Watts plan was found on the Intervals.icu calendar. ${skipped[0]}`
					: 'No Too Many Watts plan was found on the Intervals.icu calendar.'
			);
		if (payloads.length > 1) {
			for (const payload of payloads) {
				if (payload.plan.id !== best.plan.id || payload.plan.revision !== best.plan.revision)
					skipped.push(
						`Plan "${payload.plan.id}" (revision ${payload.plan.revision}) was left out; the newest plan was imported.`
					);
			}
		}
		const draft = manifestToPlanDraft(best, now);

		const imported = await deps.planImporter.import(draft);
		if (!imported.ok) return imported;
		// Mark the imported revision as already on the remote calendar: the remote events carry the
		// same plan and session IDs, so the next background sync must not push until the local plan
		// changes — a fresh instance must never rewrite or wipe the copy it just imported. The
		// marker also records the listed day range, so a later reset cleanup still finds every
		// event this import could see, however old the manifest is.
		const marked = deps.planSync.write({
			athleteId: connection.athleteId,
			planId: imported.value.planId,
			revision: imported.value.revision,
			syncedAt: now,
			oldestDay: oldest,
			newestDay: newest
		});
		if (!marked.ok)
			skipped.push(
				`The sync marker could not be saved (${marked.error}); the next background sync may push the plan again.`
			);
		const outcome: PlanImportOutcome = {
			planId: imported.value.planId,
			sessions: draft.sessions.length,
			skipped
		};
		deps.bus.emit('IntervalsPlanImported', outcome);
		return ok(outcome);
	};
