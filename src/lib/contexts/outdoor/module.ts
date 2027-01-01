// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts GPS recording, routes and imports together for the rest of the app.
 */

import { StartOutdoorTracking } from './application/use-cases/StartOutdoorTracking';
import { ImportGpxRoute } from './application/use-cases/ImportGpxRoute';
import {
	ImportStravaArchive,
	OpenImportSession
} from './application/use-cases/ImportStravaArchive';
import { PlanRoute } from './application/use-cases/PlanRoute';
import { ListTracks } from './application/use-cases/ListTracks';
import { GetTrack } from './application/use-cases/GetTrack';
import { RemoveRoute, RenameRoute } from './application/use-cases/ChangeRoute';
import {
	ListRoutes,
	ListRouteSummaries,
	GetRoute,
	GetRouteProfile
} from './application/queries/routes';
import type { OutdoorDeps } from './application/dto';

export { register } from './infrastructure/module';

/**
 * Compose the outdoor application: pages and the cockpit receive use cases and
 * queries, never the gateways or repositories. The caller owns the shared
 * LocationGateway so the cockpit and a standalone session never double-watch.
 */
export function outdoor(deps: OutdoorDeps) {
	return {
		start: StartOutdoorTracking({
			gateway: deps.gateway,
			processor: deps.processor,
			tracks: deps.tracks,
			clock: deps.clock,
			bus: deps.bus
		}),
		importRoute: ImportGpxRoute({ importer: deps.importer, routes: deps.routes, bus: deps.bus }),
		importStravaArchive: ImportStravaArchive({
			importer: deps.strava,
			store: deps.store,
			bus: deps.bus,
			newId: deps.newId,
			clock: deps.clock
		}),
		openImportSession: OpenImportSession({
			importer: deps.strava,
			store: deps.store,
			bus: deps.bus,
			newId: deps.newId,
			clock: deps.clock
		}),
		planRoute: PlanRoute({ tracks: deps.tracks, routes: deps.routes, bus: deps.bus }),
		listTracks: ListTracks(deps.tracks),
		getTrack: GetTrack(deps.tracks),
		renameRoute: RenameRoute(deps.routes),
		removeRoute: RemoveRoute(deps.routes),
		listRoutes: ListRoutes(deps.routes),
		listRouteSummaries: ListRouteSummaries(deps.routes),
		getRoute: GetRoute(deps.routes),
		getRouteProfile: GetRouteProfile(deps.routes)
	};
}

/** The outdoor operations composition exposes to the UI. */
export type OutdoorApp = ReturnType<typeof outdoor>;
