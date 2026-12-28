// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the link with Intervals.icu together and hands its actions to the pages.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type {
	ActivityImporter,
	Clock,
	ImportStateStore,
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
	PendingOAuthStore,
	RideInProgress,
	SyncStatusStore,
	UploadCandidates,
	UploadLedger,
	UploadSourceReader,
	WeightImportStore
} from './domain/ports';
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
	const importThresholds = ImportThresholds(deps);
	const upload = UploadActivity(deps);
	const importWellness = ImportWellness(deps);
	const importPastWeights = ImportPastWeights(deps);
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
		/** Finishes the OAuth flow from the callback route. */
		completeOAuth: CompleteOAuthConnect({
			config: deps.oauthConfig,
			pending: deps.pendingOAuth,
			exchange: deps.oauthExchange,
			gateway: deps.gateway,
			store: deps.store,
			bus: deps.bus,
			clock: deps.clock
		}),
		uploadStatus: readUploadStatus(deps.store, deps.ledger),
		upload,
		importHistory,
		importStatus: readImportStatus(deps.store, deps.state),
		refreshPlanned,
		planned: readPlannedWorkouts(deps.store, deps.planned),
		importThresholds,
		/** Background sync; composition decides when, the use case decides whether. */
		importWellness,
		importPastWeights,
		sync: SyncIntervals(deps, {
			importHistory,
			refreshPlanned,
			importThresholds,
			more: [importWellness, importPastWeights],
			upload
		}),
		syncStatus: () => deps.status.read()
	};
}

/** The Intervals.icu operations composition exposes to the UI. */
export type IntegrationsApp = ReturnType<typeof integrations>;
