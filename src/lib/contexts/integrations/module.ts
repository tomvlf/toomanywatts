// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import type {
	ActivityImporter,
	Clock,
	ImportStateStore,
	PlannedStore,
	RideThresholds,
	ConnectionStore,
	FitEncoder,
	IntervalsGateway,
	RideInProgress,
	UploadLedger,
	UploadSourceReader
} from './domain/ports';
import { ConnectIntervals, DisconnectIntervals } from './application/use-cases/ConnectIntervals';
import { UploadActivity } from './application/use-cases/UploadActivity';
import { readIntervalsConnection, readUploadStatus } from './application/queries/connection';
import { ImportHistory } from './application/use-cases/ImportHistory';
import { readImportStatus } from './application/queries/history';
import { RefreshPlannedWorkouts } from './application/use-cases/RefreshPlannedWorkouts';
import { ImportThresholds } from './application/use-cases/ImportThresholds';
import { readPlannedWorkouts } from './application/queries/planned';

export { register } from './infrastructure/module';

/** What the Intervals.icu integration needs from composition. */
export type IntegrationsDeps = Readonly<{
	gateway: IntervalsGateway;
	store: ConnectionStore;
	ledger: UploadLedger;
	sources: UploadSourceReader;
	encoder: FitEncoder;
	state: ImportStateStore;
	importer: ActivityImporter;
	planned: PlannedStore;
	thresholds: RideThresholds;
	bus: EventBus;
	clock: Clock;
	riding: RideInProgress;
}>;

/** Compose the Intervals.icu operations pages call; adapters stay behind the ports. */
export function integrations(deps: IntegrationsDeps) {
	return {
		connect: ConnectIntervals(deps),
		disconnect: DisconnectIntervals(deps),
		connection: readIntervalsConnection(deps.store),
		uploadStatus: readUploadStatus(deps.store, deps.ledger),
		upload: UploadActivity(deps),
		importHistory: ImportHistory(deps),
		importStatus: readImportStatus(deps.store, deps.state),
		refreshPlanned: RefreshPlannedWorkouts(deps),
		planned: readPlannedWorkouts(deps.store, deps.planned),
		importThresholds: ImportThresholds(deps)
	};
}

/** The Intervals.icu operations composition exposes to the UI. */
export type IntegrationsApp = ReturnType<typeof integrations>;
