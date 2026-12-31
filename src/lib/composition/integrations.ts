// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects the app to Intervals.icu, the one training site it can exchange activities with.
 */

import type { IntegrationsApp } from '../contexts/integrations/module';
import { initialImportMaySurpass } from '../contexts/integrations/domain/sync-budget';
import {
	bus,
	clock,
	tracks,
	backgroundFailure,
	whenIdle,
	loadOnce,
	rideInProgress
} from './shared';
import { application } from './application';
import { outdoor } from './outdoor';

/** Intervals.icu: loaded only by the pages that offer it, so no other page pulls in its code. */
export const integrations = loadOnce<IntegrationsApp>(() =>
	Promise.all([
		import('../contexts/integrations/module'),
		import('../contexts/integrations/infrastructure/gateways/intervals.http'),
		import('../contexts/integrations/infrastructure/repositories/connection.local'),
		import('../contexts/integrations/infrastructure/acl/upload-source'),
		import('../contexts/integrations/infrastructure/acl/fit-encoder'),
		import('../contexts/integrations/infrastructure/acl/outdoor-importer'),
		import('../contexts/integrations/infrastructure/acl/analysis-thresholds'),
		import('../contexts/integrations/infrastructure/acl/analysis-morning'),
		import('../contexts/integrations/infrastructure/acl/coaching-plan-source'),
		import('../contexts/integrations/infrastructure/acl/workout-export-source'),
		import('../contexts/integrations/infrastructure/acl/coaching-plan-importer'),
		import('../contexts/persistence/infrastructure/repositories/training'),
		import('../contexts/persistence/infrastructure/repositories/analysis-jobs.idb'),
		import('../contexts/integrations/infrastructure/acl/upload-candidates'),
		import('../contexts/persistence/infrastructure/repositories/ride-session.idb'),
		import('../contexts/integrations/infrastructure/gateways/oauth-route.http'),
		import('../contexts/integrations/infrastructure/repositories/oauth-pending.local'),
		import('../contexts/integrations/infrastructure/pkce')
	]).then(
		([
			mod,
			http,
			local,
			source,
			fit,
			importer,
			thresholds,
			morning,
			planSourceAcl,
			workoutExportAcl,
			planImporterAcl,
			training,
			jobs,
			candidates,
			rides,
			oauthRoute,
			pendingLocal,
			pkce
		]) => {
			const encoder = fit.workerFitEncoder();
			const oauth = oauthRoute.oauthRouteGateway();
			return mod.integrations({
				gateway: http.intervalsGateway(undefined, {
					store: local.localSyncBudget(),
					now: () => clock.now(),
					// The initial full history import may surpass the daily budget (owner
					// decision D7): exempt while the seeded catch-up has not reached today.
					initialImport: (athleteId) => {
						const read = local.localImportState().read();
						return read.ok && initialImportMaySurpass(read.value, athleteId);
					}
				}),
				store: local.localConnectionStore(),
				ledger: local.localUploadLedger(),
				sources: source.uploadSourceReader({
					recordings: training.recordingRepository(),
					samples: jobs.recordingSamplesReader(),
					tracks
				}),
				encoder,
				state: local.localImportState(),
				status: local.localSyncStatus(),
				// Through Analysis's own query and command, so its range checks and events apply.
				morning: morning.analysisMorningReadings({
					newestDay: async () => (await application()).readNewestMorningDay(),
					record: async (inputs) => (await application()).recordMorningReadings(inputs)
				}),
				// Only what the cockpit recorded goes back; imports have no ride session.
				candidates: candidates.uploadCandidates({
					recordings: training.recordingRepository(),
					sessions: rides.rideSessionReader(),
					sports: encoder.sports
				}),
				// Composition first, so the background analysis holds during the whole history
				// import and then picks the new activities up once, as it does for a Strava archive.
				importer: importer.outdoorActivityImporter(async () => {
					await application();
					return (await outdoor()).openImportSession();
				}),
				planned: local.localPlannedStore(),
				// Through Analysis's own query and command, so its checks and events apply.
				thresholds: thresholds.analysisRideThresholds({
					readHistory: async (sport) => (await application()).readThresholdHistory(sport),
					readBodyWeight: async (at) => (await application()).readBodyWeightAt(at),
					record: async (input) => (await application()).recordThresholdEntry(input)
				}),
				pastWeights: {
					record: async (weights) => (await application()).recordPastWeights(weights)
				},
				weightImport: local.localWeightImport(),
				remoteFtp: local.localRemoteFtp(),
				// Through Coaching's and Workouts' own queries and command, so their checks apply.
				planSource: planSourceAcl.coachingPlanSource(
					async () => (await application()).readPlanForSync()
				),
				workoutExport: workoutExportAcl.workoutExportSource(
					async (ids) => (await application()).readWorkoutExport(ids)
				),
				planImporter: planImporterAcl.coachingPlanImporter(
					async (input) => (await application()).importPlan(input)
				),
				planSync: local.localPlanSyncStore(),
				oauthConfig: oauth,
				oauthExchange: oauth,
				pendingOAuth: pendingLocal.localPendingOAuthStore(),
				pkce: pkce.browserOAuthPkce(),
				bus,
				clock,
				riding: rideInProgress
			});
		}
	)
);
/** True while a local import (a Strava archive or an Intervals.icu history run) stores files. */
let importRunning = false;
bus.on('ImportStarted', () => (importRunning = true));
bus.on('ImportFinished', () => (importRunning = false));
/**
 * Background Intervals.icu sync, which a saved key consents to (AGENTS.md rule 3). Loads the
 * integration only when a key is saved; never during a ride or another import, never offline.
 * The use case decides whether a run is due and keeps its outcome for the Settings panel.
 */
async function syncIntervals(force = false) {
	if (rideInProgress() || importRunning || globalThis.navigator?.onLine === false) return;
	const local =
		await import('../contexts/integrations/infrastructure/repositories/connection.local');
	const linked = local.localConnectionStore().read();
	if (!linked.ok || !linked.value) return;
	await (await integrations()).sync({ force });
}
/**
 * Whether the connected athlete's history import is still catching up (owner decision D7).
 * While it is, a trigger may sync at once instead of waiting for the due gate, so opening
 * the app or coming back online resumes the import immediately (owner decision D8). The
 * catch-up's requests are exempt from the daily budget, so these extra runs spend none.
 */
async function catchingUp(): Promise<boolean> {
	const local =
		await import('../contexts/integrations/infrastructure/repositories/connection.local');
	const linked = local.localConnectionStore().read();
	if (!linked.ok || !linked.value) return false;
	const read = local.localImportState().read();
	return read.ok && initialImportMaySurpass(read.value, linked.value.athleteId);
}
/** Whether the triggers below are already running, so that they never start twice. */
let intervalsSyncStarted = false;
/**
 * Start the sync triggers once, in the browser: idle after start, online again, every 15 min.
 * The shell calls this on every page at app start, so a saved key syncs from any page.
 */
export function startIntervalsSync() {
	if (intervalsSyncStarted || typeof globalThis.addEventListener !== 'function') return;
	intervalsSyncStarted = true;
	/** Syncs in the background; a failure is noted, never shown as a crash. */
	const quietly = (force = false) =>
		void syncIntervals(force).catch((error: unknown) =>
			backgroundFailure(`Cannot sync with Intervals.icu: ${String(error)}`)
		);
	/**
	 * Syncs at once while the history import is still catching up (owner decision D8), so
	 * opening the app or coming back online resumes the import without waiting for the due
	 * gate; otherwise the run waits its turn like any other background sync.
	 */
	const resumeCatchUp = () =>
		void catchingUp()
			.then((force) => quietly(force))
			.catch((error: unknown) =>
				backgroundFailure(`Cannot sync with Intervals.icu: ${String(error)}`)
			);
	whenIdle(resumeCatchUp, 10_000);
	globalThis.addEventListener('online', resumeCatchUp);
	setInterval(() => quietly(), 15 * 60_000);
	bus.on('IntervalsConnected', () => quietly(true));
	// A coach reset deletes the local plan; the remote cleanup runs right away instead of
	// waiting for the next scheduled run. First join any run already in flight, then force a
	// fresh one: the cleanup must see the reset, not share a run that started before it, and
	// the one-hour window between syncs must not skip it. The usual guards apply: never during
	// a ride, never offline, never without a saved key; a skipped run is picked up by the
	// triggers above.
	bus.on('PlanReset', () => {
		void (async () => {
			await syncIntervals();
			await syncIntervals(true);
		})().catch((error: unknown) =>
			backgroundFailure(`Cannot sync with Intervals.icu: ${String(error)}`)
		);
	});
}
