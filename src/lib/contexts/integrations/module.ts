// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import type {
	ActivityImporter,
	Clock,
	ImportStateStore,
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

export { register } from './infrastructure/module';

export type IntegrationsDeps = Readonly<{
	gateway: IntervalsGateway;
	store: ConnectionStore;
	ledger: UploadLedger;
	sources: UploadSourceReader;
	encoder: FitEncoder;
	state: ImportStateStore;
	importer: ActivityImporter;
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
		importStatus: readImportStatus(deps.store, deps.state)
	};
}

export type IntegrationsApp = ReturnType<typeof integrations>;
