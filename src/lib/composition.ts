// SPDX-License-Identifier: Apache-2.0
/**
 * @file The switchboard of the app. Pages ask here for the part they need, and get it already connected
 * to storage, workers and devices.
 */

import { onUpgradeBlocked } from './contexts/persistence/infrastructure/db';
import { recordStore } from './contexts/persistence/infrastructure/database';
import { CheckLocation } from './contexts/outdoor/application/use-cases/CheckLocation';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import type { DevicesApp } from './contexts/devices/module';
import { openHeatmapGrowInWorker } from './contexts/analysis/infrastructure/heatmap-grow-in-worker';
import { defaultSport } from './shared-kernel/sports';
import { application } from './composition/application';
import { refreshShownSports } from './composition/shown-sports.svelte';
import { backgroundFailure, bus, loadOnce } from './composition/shared';
import { bluetooth } from './composition/ble';

/*
 * What pages and the shell may reach. The parts live in `composition/`, one file per context;
 * together they are the only code outside a context that binds its infrastructure.
 */
export { application } from './composition/application';
export { advisor, ai, ask, chats, previewPlanFromAi } from './composition/advisor';
export {
	importActivities,
	integrations,
	replacing,
	startIntervalsSync
} from './composition/integrations';
export { chosenPerson, keepChosenFigures } from './composition/figures';
export { outdoor } from './composition/outdoor';
export { phoneBackup, phoneCopyWaits, startPhoneBackup } from './composition/phone-backup';
export { shownSports } from './composition/shown-sports.svelte';
export { screenWake } from './composition/screen-wake';
export { bus, importLock, loadOnce, rideInProgress, ridesSettled } from './composition/shared';
export type {
	AnalysisJobRepositories,
	AthleteInputRepositories,
	Container,
	TerrainRepositories
} from './composition/container';

/** The sport the rider chose last, on any page: the next page starts on it. Not a saved preference. */
export const selectedSport = { id: defaultSport };
/** Look again which sports `shownSports` offers; every page with a choice of sports calls it once. */
export const showUsedSports = () =>
	refreshShownSports(selectedSport.id, async () => (await application()).usedSports());
/** One-shot route check; binding the gateway does not request location permission. */
export const locate = CheckLocation(locationGateway);
/** Start the heatmap page's drawing worker; needs no data, so the page opens it first of all. */
export const openHeatmapGrow = openHeatmapGrowInWorker;
// Another tab on an older build holds the database open: the storage update waits for it.
onUpgradeBlocked(() =>
	backgroundFailure('Updating storage waits for other Too Many Watts tabs. Close them to continue.')
);
/** Settings and the cockpit share one set of connections, loaded only when needed. */
export const devices = loadOnce<DevicesApp>(() =>
	import('./contexts/devices/module').then((mod) =>
		mod.devices({ bus, store: recordStore('devices.saved'), bluetooth })
	)
);
