// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the link with Intervals.icu together and hands its actions to the pages.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import { IMPORT_BUSY, type ImportLock } from '$lib/shared-kernel/import-lock';
import type {
	ActivityImporter,
	Clock,
	ImportStateStore,
	LocalActivities,
	PlannedStore,
	RemoteFtpStore,
	RideThresholds,
	ConnectionStore,
	FitEncoder,
	IntervalsGateway,
	MorningReadings,
	OAuthConfigSource,
	OAuthExchange,
	OAuthPkce,
	PastWeights,
	PlanImporter,
	PlanSource,
	PlanSyncStore,
	PendingOAuthStore,
	RideInProgress,
	SyncStatusStore,
	UploadCandidates,
	UploadLedger,
	UploadSourceReader,
	WorkoutExportSource,
	WeightImportStore
} from './domain/ports';
import { PLAN_ELSEWHERE } from './domain/sync';
import { SyncIntervals } from './application/use-cases/SyncIntervals';
import {
	BeginOAuthConnect,
	CompleteOAuthConnect,
	ConnectIntervals,
	DisconnectIntervals
} from './application/use-cases/ConnectIntervals';
import { UploadActivity } from './application/use-cases/UploadActivity';
import { readIntervalsConnection, readUploadStatus } from './application/queries/connection';
import { ImportHistory } from './application/use-cases/ImportHistory';
import { readImportStatus } from './application/queries/history';
import { RefreshPlannedWorkouts } from './application/use-cases/RefreshPlannedWorkouts';
import { SyncPlanToIntervals } from './application/use-cases/SyncPlanToIntervals';
import { ImportPlanFromIntervals } from './application/use-cases/ImportPlanFromIntervals';
import { ImportThresholds } from './application/use-cases/ImportThresholds';
import { ImportPastWeights } from './application/use-cases/ImportPastWeights';
import { ImportWellness } from './application/use-cases/ImportWellness';
import { readPlannedWorkouts } from './application/queries/planned';

export { register } from './infrastructure/module';

/** What the Intervals.icu integration needs from composition. */
export type IntegrationsDeps = Readonly<{
	/** Talks to the website. */
	gateway: IntervalsGateway;
	/** Keeps the key. */
	store: ConnectionStore;
	/** Remembers what was sent. */
	ledger: UploadLedger;
	/** Reads an activity to send. */
	sources: UploadSourceReader;
	/** Makes the FIT file. */
	encoder: FitEncoder;
	/** Remembers how far the import got. */
	state: ImportStateStore;
	/** Stores a downloaded activity. */
	importer: ActivityImporter;
	/** The activities that are on this device already. */
	local: LocalActivities;
	/** One import at a time over all open tabs. */
	lock: ImportLock;
	/** Keeps the planned workouts. */
	planned: PlannedStore;
	/** Reads and stores thresholds. */
	thresholds: RideThresholds;
	/** Announces what happened. */
	bus: EventBus;
	/** The current time. */
	clock: Clock;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
	/** Remembers how the last sync went. */
	status: SyncStatusStore;
	/** Finds activities to send. */
	candidates: UploadCandidates;
	/** Analysis's morning readings, filled from Intervals.icu wellness. */
	morning: MorningReadings;
	/** Analysis's dated weights, for the days before this app knew one. */
	pastWeights: PastWeights;
	/** Remembers that the older weights are in. */
	weightImport: WeightImportStore;
	/** The FTP last seen on Intervals.icu, so only a change there is taken over. */
	remoteFtp: RemoteFtpStore;
	/** The newest coach plan for a push, through Coaching's own query. */
	planSource: PlanSource;
	/** Workout structures for the files attached to pushed events, through Workouts' own query. */
	workoutExport: WorkoutExportSource;
	/** Coaching's command that saves an imported plan. */
	planImporter: PlanImporter;
	/** The last pushed plan revision beside the link. */
	planSync: PlanSyncStore;
	/** Reads the public OAuth client configuration from the optional same-origin route. */
	oauthConfig: OAuthConfigSource;
	/** Exchanges an OAuth code for a token through the same-origin route. */
	oauthExchange: OAuthExchange;
	/** Remembers one OAuth connect attempt (sessionStorage-backed). */
	pendingOAuth: PendingOAuthStore;
	/** Generates the PKCE pair and state per connect attempt. */
	pkce: OAuthPkce;
}>;

/** Compose the Intervals.icu operations pages call; adapters stay behind the ports. */
export function integrations(deps: IntegrationsDeps) {
	const importHistory = ImportHistory(deps);
	const refreshPlanned = RefreshPlannedWorkouts(deps);
	const syncPlan = SyncPlanToIntervals(deps);
	const importPlan = ImportPlanFromIntervals(deps);
	const importThresholds = ImportThresholds(deps);
	const upload = UploadActivity(deps);
	const importWellness = ImportWellness(deps);
	const importPastWeights = ImportPastWeights(deps);
	const sync = SyncIntervals(deps, {
		importHistory,
		syncPlan,
		refreshPlanned,
		importThresholds,
		more: [importWellness, importPastWeights],
		upload
	});
	const completeOAuth = CompleteOAuthConnect({
		config: deps.oauthConfig,
		pending: deps.pendingOAuth,
		exchange: deps.oauthExchange,
		gateway: deps.gateway,
		store: deps.store,
		state: deps.state,
		bus: deps.bus,
		clock: deps.clock,
		riding: deps.riding
	});
	return {
		connect: ConnectIntervals(deps),
		disconnect: DisconnectIntervals(deps),
		connection: readIntervalsConnection(deps.store),
		/** The public OAuth client configuration; null hides the OAuth button. */
		oauthConfig: () => deps.oauthConfig.read(),
		/** Starts the OAuth flow; the UI navigates to the returned authorize URL. */
		beginOAuth: BeginOAuthConnect({
			config: deps.oauthConfig,
			pending: deps.pendingOAuth,
			pkce: deps.pkce,
			riding: deps.riding,
			clock: deps.clock
		}),
		/**
		 * Finishes the OAuth flow from the callback route. A successful connect starts the
		 * sync at once: the callback page loads fresh, so the background triggers may not be
		 * listening yet, and the seeded import should not wait for them. The sync never
		 * rejects — failures are kept in the sync status for Settings.
		 */
		completeOAuth: async (input: { code: string; state: string }) => {
			const result = await completeOAuth(input);
			if (result.ok) void sync({ force: true });
			return result;
		},
		uploadStatus: readUploadStatus(deps.store, deps.ledger),
		upload,
		/** The import the athlete starts by hand: a background run makes room for it. */
		importHistory: async (
			input: Parameters<typeof importHistory>[0]
		): ReturnType<typeof importHistory> => {
			const done = await deps.lock.takeOver((signal) =>
				importHistory({
					...input,
					signal: input.signal ? AbortSignal.any([input.signal, signal]) : signal
				})
			);
			return done ?? err(IMPORT_BUSY);
		},
		importStatus: readImportStatus(deps.store, deps.state),
		refreshPlanned,
		/**
		 * Push the coach's plan to the calendar; force skips the unchanged-revision check, and
		 * replace takes the place of a plan made on another device.
		 */
		syncPlan: async (input?: { force?: boolean; replace?: boolean }) => {
			const done = await syncPlan(input);
			if (!done.ok) return done;
			// The choice is made, so the last sync's question about it goes too.
			const last = deps.status.read();
			if (last.ok && last.value?.lastError === PLAN_ELSEWHERE)
				deps.status.write({ ...last.value, lastError: null });
			return done;
		},
		/** Import a coach plan from the calendar onto a fresh instance. */
		importPlan: () => importPlan(),
		planned: readPlannedWorkouts(deps.store, deps.planned),
		importThresholds,
		/** Background sync; composition decides when, the use case decides whether. */
		importWellness,
		importPastWeights,
		sync,
		syncStatus: () => deps.status.read(),
		/** The last pushed plan revision beside the link. */
		planSyncStatus: () => deps.planSync.read(),
		/** Whether a coaching plan exists locally; import is refused while one does. */
		hasPlan: async () => {
			const latest = await deps.planSource.latest();
			return latest.ok ? ok(latest.value !== null) : latest;
		}
	};
}

/** The Intervals.icu operations composition exposes to the UI. */
export type IntegrationsApp = ReturnType<typeof integrations>;
